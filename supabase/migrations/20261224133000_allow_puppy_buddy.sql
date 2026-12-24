begin;

alter table public.student_buddy_preferences
  drop constraint student_buddy_preferences_buddy_check,
  add constraint student_buddy_preferences_buddy_check check (buddy in ('fox', 'owl', 'rabbit', 'otter', 'puppy'));

commit;
