begin;

create table public.student_reward_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  owner_id uuid not null,
  event_type text not null check (event_type in ('exam-submitted', 'exam-strong-score', 'typing-practice', 'storybook-complete')),
  source_id text not null check (length(source_id) between 1 and 128),
  stars_awarded integer not null check (stars_awarded between 0 and 20),
  xp_awarded integer not null check (xp_awarded between 0 and 20),
  created_at timestamptz not null default now(),
  unique (student_id, event_type, source_id)
);

alter table public.student_reward_events enable row level security;
revoke all on public.student_reward_events from public, anon, authenticated;
grant select, insert on public.student_reward_events to service_role;

create or replace function public.award_student_activity_reward(
  p_student_id uuid,
  p_owner_id uuid,
  p_event_type text,
  p_source_id text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_stars integer;
  v_xp integer;
  v_event_id uuid;
begin
  if p_source_id is null or length(p_source_id) < 1 or length(p_source_id) > 128 then
    raise exception 'Invalid reward source.';
  end if;

  case p_event_type
    when 'exam-submitted' then v_stars := 5; v_xp := 5;
    when 'exam-strong-score' then v_stars := 12; v_xp := 10;
    when 'typing-practice' then v_stars := 2; v_xp := 2;
    when 'storybook-complete' then v_stars := 12; v_xp := 15;
    else raise exception 'Unsupported reward activity.';
  end case;

  if not exists (
    select 1 from public.students s
    where s.id = p_student_id and s.owner_id = p_owner_id and s.is_active = true
  ) then
    raise exception 'Student is not eligible for this reward.';
  end if;

  insert into public.student_reward_events (student_id, owner_id, event_type, source_id, stars_awarded, xp_awarded)
  values (p_student_id, p_owner_id, p_event_type, p_source_id, v_stars, v_xp)
  on conflict (student_id, event_type, source_id) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return false;
  end if;

  insert into public.student_progress (student_id, owner_id)
  values (p_student_id, p_owner_id)
  on conflict (student_id) do nothing;

  update public.student_progress
  set stars = stars + v_stars,
      xp = xp + v_xp,
      updated_at = now()
  where student_id = p_student_id and owner_id = p_owner_id;

  if not found then
    raise exception 'Student reward balance could not be updated.';
  end if;

  return true;
end;
$$;

revoke all on function public.award_student_activity_reward(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.award_student_activity_reward(uuid, uuid, text, text) to service_role;

commit;
