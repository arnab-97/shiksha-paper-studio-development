begin;

create table public.student_avatars (
  student_id uuid primary key references public.students(id) on delete cascade,
  avatar_png bytea not null check (octet_length(avatar_png) between 33 and 800000),
  updated_at timestamptz not null default now()
);
alter table public.student_avatars enable row level security;
revoke all on public.student_avatars from public, anon, authenticated, service_role;
grant select, insert, update on public.student_avatars to service_role;

create table public.student_image_daily_usage (
  student_id uuid not null references public.students(id) on delete cascade,
  usage_day date not null,
  images smallint not null check (images between 1 and 10),
  primary key (student_id, usage_day)
);
alter table public.student_image_daily_usage enable row level security;
revoke all on public.student_image_daily_usage from public, anon, authenticated, service_role;
grant select on public.student_image_daily_usage to service_role;

create or replace function public.create_student_character(p_student uuid, p_id uuid, p_title text, p_sketch bytea)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_day date := timezone('Asia/Kolkata', now())::date;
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
    select images into v_used from public.student_image_daily_usage where student_id = p_student and usage_day = v_day;
    return coalesce(v_used, 0);
  end if;

  insert into public.student_image_daily_usage as counter (student_id, usage_day, images)
  values (p_student, v_day, 1)
  on conflict (student_id, usage_day) do update set images = counter.images + 1 where counter.images < 10
  returning images into v_used;
  if not found then raise exception 'Daily image limit reached' using errcode = 'CH002'; end if;

  insert into public.student_character_activity (student_id, character_id, character_title, activity_type)
  values (p_student, p_id, p_title, 'sketch_created');
  return v_used;
end;
$$;

create or replace function public.save_student_avatar(p_student uuid, p_png bytea)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_day date := timezone('Asia/Kolkata', now())::date;
  v_used integer;
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then raise exception 'Inactive student' using errcode = 'CH001'; end if;
  if p_png is null or octet_length(p_png) < 33 or octet_length(p_png) > 800000 then
    raise exception 'Invalid avatar image' using errcode = '22023';
  end if;

  insert into public.student_image_daily_usage as counter (student_id, usage_day, images)
  values (p_student, v_day, 1)
  on conflict (student_id, usage_day) do update set images = counter.images + 1 where counter.images < 10
  returning images into v_used;
  if not found then raise exception 'Daily image limit reached' using errcode = 'CH002'; end if;

  insert into public.student_avatars (student_id, avatar_png)
  values (p_student, p_png)
  on conflict (student_id) do update set avatar_png = excluded.avatar_png, updated_at = now();
  return v_used;
end;
$$;

revoke all on function public.create_student_character(uuid, uuid, text, bytea), public.save_student_avatar(uuid, bytea) from public, anon, authenticated, service_role;
grant execute on function public.create_student_character(uuid, uuid, text, bytea), public.save_student_avatar(uuid, bytea) to service_role;

commit;
