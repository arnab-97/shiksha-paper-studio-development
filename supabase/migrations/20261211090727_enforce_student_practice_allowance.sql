begin;
lock table public.practice_sets in share row exclusive mode;

create table public.student_practice_usage (
  attempt_id uuid primary key references public.student_attempts(id) on delete cascade,
  sets_used smallint not null check (sets_used between 1 and 3)
);
alter table public.student_practice_usage enable row level security;
revoke all on public.student_practice_usage from public, anon, authenticated, service_role;
grant select on public.student_practice_usage to service_role;
revoke all on public.practice_sets from public, anon, authenticated;

insert into public.student_practice_usage (attempt_id, sets_used)
select attempt_id, least(count(*), 3)::smallint from public.practice_sets group by attempt_id;

create unique index practice_sets_one_open_per_attempt on public.practice_sets (attempt_id) where completed_at is null;

create function public.consume_student_practice_allowance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1
  from public.student_attempts a
  join public.students s on s.id = a.student_id
  join public.assessments x on x.id = a.assessment_id and x.owner_id = s.owner_id
  join public.student_result_reviews r on r.attempt_id = a.id and r.assessment_id = x.id and r.student_id = s.id and r.owner_id = s.owner_id
  where a.id = new.attempt_id and s.id = new.student_id and s.owner_id = new.owner_id
    and s.is_active and a.status = 'evaluated' and x.results_released and r.status = 'accepted'
  for share of a, s, x, r;
  if not found then
    raise exception 'Reviewed result is not available' using errcode = 'PS001';
  end if;

  insert into public.student_practice_usage as usage (attempt_id, sets_used)
  values (new.attempt_id, 1)
  on conflict (attempt_id) do update set sets_used = usage.sets_used + 1 where usage.sets_used < 3;
  if not found then
    raise exception 'All three practice sets have been used' using errcode = 'PS002';
  end if;
  return new;
end;
$$;
revoke all on function public.consume_student_practice_allowance() from public, anon, authenticated;
create trigger consume_student_practice_allowance before insert on public.practice_sets
for each row execute function public.consume_student_practice_allowance();
commit;
