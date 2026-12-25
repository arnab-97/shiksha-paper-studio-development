begin;

alter table public.student_progress
  add column if not exists owned_items text[] not null default '{}'::text[];

comment on column public.student_progress.owned_items is
  'Reward items (profile frames, banners and study themes) unlocked with stars.';

commit;
