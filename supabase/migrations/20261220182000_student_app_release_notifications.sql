begin;

create table public.student_release_notifications (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  kind text not null check (kind in ('exam', 'result')),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (assessment_id, kind, student_id)
);
create index student_release_inbox_by_student on public.student_release_notifications(student_id, created_at desc);

create table public.student_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null,
  student_id uuid not null references public.students(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now(),
  unique (student_id, device_id)
);

create table public.student_push_keys (
  id boolean primary key default true check (id),
  public_key text not null,
  private_key text not null
);

create table public.student_push_deliveries (
  notification_id uuid not null references public.student_release_notifications(id) on delete cascade,
  subscription_id uuid not null references public.student_push_subscriptions(id) on delete cascade,
  claim text not null,
  claimed_until timestamptz not null,
  done boolean not null default false,
  primary key (notification_id, subscription_id)
);

alter table public.student_release_notifications enable row level security;
alter table public.student_push_subscriptions enable row level security;
alter table public.student_push_keys enable row level security;
alter table public.student_push_deliveries enable row level security;
revoke all on public.student_release_notifications, public.student_push_subscriptions, public.student_push_keys, public.student_push_deliveries from public, anon, authenticated;
grant select, insert, update, delete on public.student_release_notifications, public.student_push_subscriptions, public.student_push_keys, public.student_push_deliveries to service_role;

create view public.student_release_inbox with (security_invoker = true) as
select n.id, n.student_id, n.assessment_id, n.kind, n.created_at, n.read_at, a.title, a.status
from public.student_release_notifications n
join public.assessments a on a.id = n.assessment_id
join public.students s on s.id = n.student_id and s.owner_id = a.owner_id and s.is_active
join public.assessment_assignments aa on aa.assessment_id = a.id and aa.student_id = s.id
where (n.kind = 'exam' and a.status in ('live', 'scheduled', 'closed'))
   or (n.kind = 'result' and a.status = 'closed' and a.results_released and exists (
     select from public.student_attempts t where t.assessment_id = a.id and t.student_id = s.id and t.status = 'evaluated' and t.score is not null
   ));
revoke all on public.student_release_inbox from public, anon, authenticated;
grant select on public.student_release_inbox to service_role;

create view public.student_release_push_targets with (security_invoker = true) as
select n.id as notification_id, d.id as subscription_id, n.assessment_id, n.kind, d.endpoint, d.p256dh, d.auth_key, d.student_id
from public.student_release_inbox n
join public.student_push_subscriptions d on d.student_id = n.student_id and d.created_at <= n.created_at
left join public.student_push_deliveries p on p.notification_id = n.id and p.subscription_id = d.id
where (n.kind = 'result' or n.status in ('live', 'scheduled')) and n.created_at > now() - interval '1 day' and not coalesce(p.done, false);
revoke all on public.student_release_push_targets from public, anon, authenticated;
grant select on public.student_release_push_targets to service_role;

create function public.create_student_release_notices() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'assessment_assignments' then
    insert into public.student_release_notifications (student_id, assessment_id, kind)
    select s.id, a.id, 'exam' from public.assessments a
    join public.students s on s.id = new.student_id and s.owner_id = a.owner_id and s.is_active
    where a.id = new.assessment_id and a.status in ('live', 'scheduled')
    on conflict do nothing;
    return new;
  end if;
  if old.status = 'draft' and new.status in ('live', 'scheduled') then
    insert into public.student_release_notifications (student_id, assessment_id, kind)
    select s.id, new.id, 'exam' from public.assessment_assignments aa
    join public.students s on s.id = aa.student_id and s.owner_id = new.owner_id and s.is_active
    where aa.assessment_id = new.id on conflict do nothing;
  end if;
  if not old.results_released and new.results_released and new.status = 'closed' then
    insert into public.student_release_notifications (student_id, assessment_id, kind)
    select s.id, new.id, 'result' from public.student_attempts t
    join public.students s on s.id = t.student_id and s.owner_id = new.owner_id and s.is_active
    join public.assessment_assignments aa on aa.assessment_id = new.id and aa.student_id = s.id
    where t.assessment_id = new.id and t.status = 'evaluated' and t.score is not null on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.create_student_release_notices() from public, anon, authenticated;
create trigger student_release_notice_on_publish after update of status, results_released on public.assessments for each row execute function public.create_student_release_notices();
create trigger student_release_notice_on_assignment after insert on public.assessment_assignments for each row execute function public.create_student_release_notices();

create function public.claim_student_push(p_notice uuid, p_device uuid, p_claim text) returns boolean
language sql set search_path = '' as $$
  with claimed as (
    insert into public.student_push_deliveries (notification_id, subscription_id, claim, claimed_until)
    select p_notice, p_device, p_claim, now() + interval '2 minutes'
    from public.student_release_push_targets where notification_id = p_notice and subscription_id = p_device
    on conflict (notification_id, subscription_id) do update set claim = excluded.claim, claimed_until = excluded.claimed_until
    where not student_push_deliveries.done and (student_push_deliveries.claim = p_claim or student_push_deliveries.claimed_until < now())
    returning 1
  ) select exists(select from claimed);
$$;
revoke all on function public.claim_student_push(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_student_push(uuid, uuid, text) to service_role;

alter table public.student_attempts add column last_focus_event_at timestamptz;
create function public.record_student_exam_focus(p_attempt uuid, p_student uuid) returns integer
language plpgsql set search_path = '' as $$
declare count_events integer;
begin
  update public.student_attempts t
  set focus_events = coalesce(t.focus_events, 0) + 1, last_focus_event_at = now()
  from public.assessments a, public.students s, public.assessment_assignments aa, public.question_papers p
  where t.id = p_attempt and t.student_id = p_student and t.status = 'in_progress'
    and (t.last_focus_event_at is null or t.last_focus_event_at <= now() - interval '2 seconds')
    and a.id = t.assessment_id and a.status in ('live', 'scheduled')
    and (a.starts_at is null or a.starts_at <= now()) and (a.ends_at is null or a.ends_at > now())
    and s.id = t.student_id and s.owner_id = a.owner_id and s.is_active
    and aa.assessment_id = a.id and aa.student_id = s.id
    and p.id = a.paper_id and p.owner_id = a.owner_id
    and t.started_at + make_interval(mins => p.duration_minutes, secs => coalesce(t.paused_seconds, 0)) > now()
  returning t.focus_events into count_events;
  return count_events;
end;
$$;
revoke all on function public.record_student_exam_focus(uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_student_exam_focus(uuid, uuid) to service_role;

commit;
