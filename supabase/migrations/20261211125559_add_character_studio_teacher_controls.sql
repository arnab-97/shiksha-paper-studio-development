begin;

create table public.student_character_studio_settings (
  student_id uuid primary key references public.students(id) on delete cascade,
  sketching_enabled boolean not null default true,
  colouring_enabled boolean not null default true,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.student_character_studio_settings enable row level security;
revoke all on public.student_character_studio_settings from public, anon, authenticated, service_role;
grant select, insert, update on public.student_character_studio_settings to service_role;

create table public.student_character_activity (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  character_id uuid not null,
  character_title text not null check (char_length(character_title) between 1 and 60),
  activity_type text not null check (activity_type in ('sketch_created', 'colour_saved')),
  occurred_at timestamptz not null default now()
);
create index student_character_activity_recent on public.student_character_activity (student_id, occurred_at desc, id desc);
alter table public.student_character_activity enable row level security;
revoke all on public.student_character_activity from public, anon, authenticated, service_role;
grant select on public.student_character_activity to service_role;

create or replace function public.create_student_character(p_student uuid, p_id uuid, p_title text, p_sketch bytea)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', timezone('Asia/Kolkata', now()))::date;
  v_used integer;
  v_enabled boolean;
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then raise exception 'Inactive student' using errcode = 'CH001'; end if;
  select coalesce((select sketching_enabled from public.student_character_studio_settings where student_id = p_student), true) into v_enabled;
  if not v_enabled then raise exception 'Sketch creation disabled' using errcode = 'CH003'; end if;
  insert into public.student_characters (student_id, id, title, sketch_png)
  values (p_student, p_id, p_title, p_sketch) on conflict (student_id, id) do nothing;
  if not found then
    select sketches into v_used from public.student_character_usage where student_id = p_student and month_start = v_month;
    return coalesce(v_used, 0);
  end if;
  insert into public.student_character_usage as counter (student_id, month_start, sketches)
  values (p_student, v_month, 1)
  on conflict (student_id, month_start) do update set sketches = counter.sketches + 1 where counter.sketches < 15
  returning sketches into v_used;
  if not found then raise exception 'Monthly sketch limit reached' using errcode = 'CH002'; end if;
  insert into public.student_character_activity (student_id, character_id, character_title, activity_type)
  values (p_student, p_id, p_title, 'sketch_created');
  return v_used;
end;
$$;

create or replace function public.colour_student_character(p_student uuid, p_id uuid, p_colour bytea)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_enabled boolean;
  v_title text;
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then raise exception 'Inactive student' using errcode = 'CH001'; end if;
  select coalesce((select colouring_enabled from public.student_character_studio_settings where student_id = p_student), true) into v_enabled;
  if not v_enabled then raise exception 'Colouring disabled' using errcode = 'CH003'; end if;
  update public.student_characters set colour_png = p_colour, updated_at = now()
  where student_id = p_student and id = p_id returning title into v_title;
  if not found then return false; end if;
  insert into public.student_character_activity (student_id, character_id, character_title, activity_type)
  values (p_student, p_id, v_title, 'colour_saved');
  return true;
end;
$$;

create or replace function public.set_student_character_feature(p_student uuid, p_owner uuid, p_feature text, p_enabled boolean, p_updated_by uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_feature is null or p_feature not in ('sketching', 'colouring') or p_enabled is null then
    raise exception 'Invalid Character Studio feature setting' using errcode = '22023';
  end if;
  if p_updated_by is distinct from p_owner then
    raise exception 'Invalid educator' using errcode = '42501';
  end if;
  if not exists (select 1 from public.students where id = p_student and owner_id = p_owner) then
    return false;
  end if;
  insert into public.student_character_studio_settings (student_id, sketching_enabled, colouring_enabled, updated_by)
  values (
    p_student,
    case when p_feature = 'sketching' then p_enabled else true end,
    case when p_feature = 'colouring' then p_enabled else true end,
    p_updated_by
  )
  on conflict (student_id) do update set
    sketching_enabled = case when p_feature = 'sketching' then p_enabled else public.student_character_studio_settings.sketching_enabled end,
    colouring_enabled = case when p_feature = 'colouring' then p_enabled else public.student_character_studio_settings.colouring_enabled end,
    updated_by = p_updated_by,
    updated_at = now();
  return true;
end;
$$;

revoke all on function public.create_student_character(uuid, uuid, text, bytea), public.colour_student_character(uuid, uuid, bytea), public.set_student_character_feature(uuid, uuid, text, boolean, uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_student_character(uuid, uuid, text, bytea), public.colour_student_character(uuid, uuid, bytea), public.set_student_character_feature(uuid, uuid, text, boolean, uuid) to service_role;

commit;
