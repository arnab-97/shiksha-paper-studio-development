begin;
create table public.student_characters (
  student_id uuid not null references public.students(id) on delete cascade,
  id uuid not null,
  title text not null check (char_length(title) between 1 and 60),
  sketch_png bytea not null check (octet_length(sketch_png) between 33 and 800000),
  colour_png bytea check (octet_length(colour_png) between 33 and 800000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (student_id, id)
);
create index student_characters_recent on public.student_characters (student_id, updated_at desc, id);
create table public.student_character_usage (
  student_id uuid not null references public.students(id) on delete cascade,
  month_start date not null,
  sketches smallint not null check (sketches between 1 and 10),
  primary key (student_id, month_start)
);
alter table public.student_characters enable row level security;
alter table public.student_character_usage enable row level security;
revoke all on public.student_characters, public.student_character_usage from public, anon, authenticated, service_role;
grant select on public.student_characters, public.student_character_usage to service_role;

create function public.create_student_character(p_student uuid, p_id uuid, p_title text, p_sketch bytea)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', timezone('Asia/Kolkata', now()))::date;
  v_used integer;
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then raise exception 'Inactive student' using errcode = 'CH001'; end if;
  insert into public.student_characters (student_id, id, title, sketch_png)
  values (p_student, p_id, p_title, p_sketch) on conflict (student_id, id) do nothing;
  if not found then
    select sketches into v_used from public.student_character_usage where student_id = p_student and month_start = v_month;
    return coalesce(v_used, 0);
  end if;
  insert into public.student_character_usage as counter (student_id, month_start, sketches)
  values (p_student, v_month, 1)
  on conflict (student_id, month_start) do update set sketches = counter.sketches + 1 where counter.sketches < 10
  returning sketches into v_used;
  if not found then raise exception 'Monthly sketch limit reached' using errcode = 'CH002'; end if;
  return v_used;
end;
$$;

create function public.colour_student_character(p_student uuid, p_id uuid, p_colour bytea)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then raise exception 'Inactive student' using errcode = 'CH001'; end if;
  update public.student_characters set colour_png = p_colour, updated_at = now() where student_id = p_student and id = p_id;
  return found;
end;
$$;
revoke all on function public.create_student_character(uuid, uuid, text, bytea), public.colour_student_character(uuid, uuid, bytea) from public, anon, authenticated, service_role;
grant execute on function public.create_student_character(uuid, uuid, text, bytea), public.colour_student_character(uuid, uuid, bytea) to service_role;
commit;
