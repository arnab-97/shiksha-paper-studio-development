begin;

-- Profile reward notifications share the unified student inbox.
alter table public.student_notifications drop constraint if exists student_notifications_kind_check;
alter table public.student_notifications add constraint student_notifications_kind_check
  check (kind in ('storybook_published', 'daily_syllabus_fact', 'missed_exam_alert', 'reward_earned', 'achievement_unlocked', 'level_up'));

-- Daily learning streak tracked separately from the login check-in streak.
alter table public.student_progress
  add column if not exists learning_current_streak integer not null default 0,
  add column if not exists learning_longest_streak integer not null default 0,
  add column if not exists last_learning_date date;

create table if not exists public.student_study_days (
  student_id uuid not null references public.students(id) on delete cascade,
  study_date date not null,
  source text not null check (source in ('daily_fact', 'chapter', 'sprint', 'exam')),
  xp_awarded integer not null default 0,
  stars_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (student_id, study_date)
);

create table if not exists public.student_chapter_completions (
  student_id uuid not null references public.students(id) on delete cascade,
  chapter_id uuid not null references public.syllabus_chapters(id) on delete cascade,
  owner_id uuid not null,
  xp_awarded integer not null default 0,
  stars_awarded integer not null default 0,
  completed_at timestamptz not null default now(),
  primary key (student_id, chapter_id)
);
create index if not exists student_chapter_completions_student_idx on public.student_chapter_completions (student_id, completed_at desc);

alter table public.student_study_days enable row level security;
alter table public.student_chapter_completions enable row level security;
revoke all on public.student_study_days, public.student_chapter_completions from public, anon, authenticated;
grant select, insert, update, delete on public.student_study_days, public.student_chapter_completions to service_role;

create or replace function public.record_student_study_day(
  p_student_id uuid,
  p_owner_id uuid,
  p_source text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_streak integer;
  v_xp integer := 8;
  v_stars integer := 5;
  v_inserted boolean;
begin
  if p_source not in ('daily_fact', 'chapter', 'sprint', 'exam') then
    raise exception 'Unsupported study activity.';
  end if;

  if not exists (
    select 1 from public.students s
    where s.id = p_student_id and s.owner_id = p_owner_id and s.is_active = true
  ) then
    raise exception 'Student is not eligible for this reward.';
  end if;

  insert into public.student_progress (student_id, owner_id)
  values (p_student_id, p_owner_id)
  on conflict (student_id) do nothing;

  insert into public.student_study_days (student_id, study_date, source, xp_awarded, stars_awarded)
  values (p_student_id, v_today, p_source, v_xp, v_stars)
  on conflict (student_id, study_date) do nothing
  returning true into v_inserted;

  if v_inserted is null then
    select coalesce(learning_current_streak, 0) into v_streak
    from public.student_progress where student_id = p_student_id;
    return jsonb_build_object('recorded', false, 'streak', coalesce(v_streak, 0), 'xp_awarded', 0, 'stars_awarded', 0);
  end if;

  select case
    when last_learning_date = v_today - 1 then coalesce(learning_current_streak, 0) + 1
    else 1
  end
  into v_streak
  from public.student_progress where student_id = p_student_id;

  update public.student_progress
  set xp = xp + v_xp,
      stars = stars + v_stars,
      learning_current_streak = v_streak,
      learning_longest_streak = greatest(coalesce(learning_longest_streak, 0), v_streak),
      last_learning_date = v_today,
      updated_at = now()
  where student_id = p_student_id and owner_id = p_owner_id;

  if not found then
    raise exception 'Study reward could not be saved.';
  end if;

  return jsonb_build_object('recorded', true, 'streak', v_streak, 'xp_awarded', v_xp, 'stars_awarded', v_stars);
end;
$$;

revoke all on function public.record_student_study_day(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_student_study_day(uuid, uuid, text) to service_role;

create or replace function public.complete_student_chapter(
  p_student_id uuid,
  p_owner_id uuid,
  p_chapter_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_class smallint;
  v_chapter_title text;
  v_subject text;
  v_xp integer := 20;
  v_stars integer := 15;
  v_inserted boolean;
  v_study jsonb;
begin
  select s.class_level into v_class
  from public.students s
  where s.id = p_student_id and s.owner_id = p_owner_id and s.is_active = true;
  if not found then
    raise exception 'Student is not eligible for this reward.';
  end if;

  select c.title, sy.subject into v_chapter_title, v_subject
  from public.syllabus_chapters c
  join public.syllabi sy on sy.id = c.syllabus_id
  where c.id = p_chapter_id
    and sy.owner_id = p_owner_id
    and sy.class_level = v_class
    and sy.status = 'active';
  if not found then
    raise exception 'Chapter is not available for this class.';
  end if;

  insert into public.student_progress (student_id, owner_id)
  values (p_student_id, p_owner_id)
  on conflict (student_id) do nothing;

  insert into public.student_chapter_completions (student_id, chapter_id, owner_id, xp_awarded, stars_awarded)
  values (p_student_id, p_chapter_id, p_owner_id, v_xp, v_stars)
  on conflict (student_id, chapter_id) do nothing
  returning true into v_inserted;

  if v_inserted is null then
    return jsonb_build_object('recorded', false, 'chapter_title', v_chapter_title, 'subject', v_subject,
      'xp_awarded', 0, 'stars_awarded', 0, 'learning_recorded', false, 'learning_streak', 0);
  end if;

  update public.student_progress
  set xp = xp + v_xp, stars = stars + v_stars, updated_at = now()
  where student_id = p_student_id and owner_id = p_owner_id;

  v_study := public.record_student_study_day(p_student_id, p_owner_id, 'chapter');

  return jsonb_build_object(
    'recorded', true,
    'chapter_title', v_chapter_title,
    'subject', v_subject,
    'xp_awarded', v_xp + coalesce((v_study->>'xp_awarded')::integer, 0),
    'stars_awarded', v_stars + coalesce((v_study->>'stars_awarded')::integer, 0),
    'learning_recorded', coalesce((v_study->>'recorded')::boolean, false),
    'learning_streak', coalesce((v_study->>'streak')::integer, 0)
  );
end;
$$;

revoke all on function public.complete_student_chapter(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.complete_student_chapter(uuid, uuid, uuid) to service_role;

commit;
