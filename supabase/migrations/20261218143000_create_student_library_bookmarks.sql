begin;
create table public.student_library_bookmarks (
  student_id uuid not null references public.students(id) on delete cascade,
  work_id text not null check (work_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  created_at timestamptz not null default now(),
  primary key (student_id, work_id)
);
create index student_library_bookmarks_recent_idx on public.student_library_bookmarks (student_id, created_at desc, work_id);
alter table public.student_library_bookmarks enable row level security;
revoke all on table public.student_library_bookmarks from public, anon, authenticated, service_role;
grant select, insert, delete on table public.student_library_bookmarks to service_role;
commit;
