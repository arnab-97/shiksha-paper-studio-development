begin;
create table if not exists public.student_avatar_preferences (
  student_id uuid primary key references public.students(id) on delete cascade,
  gender text not null check (gender in ('unspecified', 'boy', 'girl', 'nonbinary'))
);
alter table public.student_avatar_preferences enable row level security;
revoke all on table public.student_avatar_preferences from public, anon, authenticated;
grant select, insert, update on table public.student_avatar_preferences to service_role;
commit;
