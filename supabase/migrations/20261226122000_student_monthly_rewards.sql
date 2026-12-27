begin;

create table public.student_badge_history (
  student_id uuid not null references public.students(id) on delete cascade,
  badge_id text not null,
  month_start date not null,
  earned_at timestamptz not null,
  stars_awarded integer not null check (stars_awarded between 0 and 30),
  primary key (student_id, badge_id, month_start)
);
alter table public.student_badge_history enable row level security;
revoke all on public.student_badge_history from public, anon, authenticated;
grant select, insert on public.student_badge_history to service_role;

insert into public.student_badge_history(student_id,badge_id,month_start,earned_at,stars_awarded)
select student_id,badge_id,date_trunc('month', earned_at at time zone 'Asia/Kolkata')::date,earned_at,
  case when badge_id like '%-gold' then 30 when badge_id like '%-silver' then 20 else 15 end
from public.student_badges;

create function public.award_monthly_student_badges(p_student uuid,p_owner uuid,p_badges text[])
returns table(badge_id text,earned_at timestamptz)
language plpgsql set search_path = '' as $$
declare
  stamp timestamptz := statement_timestamp();
  period date := date_trunc('month', stamp at time zone 'Asia/Kolkata')::date;
  bonus integer;
  awarded text[];
begin
  if not exists(select from public.students s where s.id=p_student and s.owner_id=p_owner and s.is_active) then
    raise exception 'Student is not eligible';
  end if;
  with added as (
    insert into public.student_badge_history as h(student_id,badge_id,month_start,earned_at,stars_awarded)
    select distinct p_student,id,period,stamp,
      case when id like '%-gold' then 30 when id like '%-silver' then 20 else 15 end
    from unnest(p_badges) i(id)
    where id ~ '^(first-spark|(streak-keeper|clean-10|sharp-score|subject-specialist)(-silver|-gold)?)$'
    on conflict on constraint student_badge_history_pkey do nothing
    returning h.badge_id,h.stars_awarded
  ) select array_agg(a.badge_id),sum(a.stars_awarded)::integer into awarded,bonus from added a;
  if coalesce(bonus,0) = 0 then return; end if;
  update public.student_progress set stars=stars+bonus,updated_at=stamp where student_id=p_student and owner_id=p_owner;
  if not found then raise exception 'Student balance unavailable'; end if;
  return query select id,stamp from unnest(awarded) b(id);
end;
$$;

create function public.record_reward_checkin(p_student uuid,p_owner uuid)
returns table(streak integer,stars_awarded integer,previous_xp integer)
language plpgsql set search_path = '' as $$
declare
  today date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
  p public.student_progress;
begin
  if not exists(select from public.students s where s.id=p_student and s.owner_id=p_owner and s.is_active) then
    raise exception 'Student is not eligible';
  end if;
  insert into public.student_checkins(student_id,checkin_date,xp_awarded) values(p_student,today,10) on conflict do nothing;
  if not found then return; end if;
  insert into public.student_progress(student_id,owner_id) values(p_student,p_owner) on conflict do nothing;
  select * into strict p from public.student_progress where student_id=p_student and owner_id=p_owner for update;
  streak := case when p.last_checkin_date=today-1 then p.current_streak+1 else 1 end;
  stars_awarded := 4 + case when streak>=7 then 6 when streak>=5 then 4 when streak>=3 then 3 else 0 end;
  previous_xp := p.xp;
  update public.student_progress set xp=xp+10,stars=stars+stars_awarded,current_streak=streak,
    longest_streak=greatest(longest_streak,streak),last_checkin_date=today,updated_at=now()
    where student_id=p_student and owner_id=p_owner;
  return next;
end;
$$;

create table public.student_sprint_reward_receipts (
  attempt_id uuid primary key references public.daily_sprint_attempts(id) on delete cascade
);
alter table public.student_sprint_reward_receipts enable row level security;
revoke all on public.student_sprint_reward_receipts from public, anon, authenticated;
grant select, insert on public.student_sprint_reward_receipts to service_role;

create function public.credit_student_sprint_progress(p_student uuid,p_owner uuid,p_attempt uuid)
returns integer
language plpgsql set search_path = '' as $$
declare previous_xp integer; a public.daily_sprint_attempts; perfect boolean;
begin
  select t.* into strict a from public.daily_sprint_attempts t join public.students s on s.id=t.student_id and s.owner_id=t.owner_id and s.is_active
    where t.id=p_attempt and t.student_id=p_student and t.owner_id=p_owner and t.status='submitted';
  if a.correct_count is null then raise exception 'Sprint score unavailable'; end if;
  insert into public.student_sprint_reward_receipts(attempt_id) values(p_attempt) on conflict do nothing;
  if not found then return null; end if;
  perfect := a.correct_count=10 and a.total_count=10;
  insert into public.student_progress(student_id,owner_id) values(p_student,p_owner) on conflict do nothing;
  update public.student_progress set xp=xp+10+a.correct_count*2+case when perfect then 10 else 0 end,
    stars=stars+2+case when a.correct_count>=8 then 3 else 0 end+case when perfect then 3 else 0 end,updated_at=now()
    where student_id=p_student and owner_id=p_owner
    returning xp-10-a.correct_count*2-case when perfect then 10 else 0 end into strict previous_xp;
  return previous_xp;
end;
$$;

create function public.student_classmates_month(p_viewer uuid)
returns table(id uuid,full_name text,xp integer,equipped_frame text,equipped_banner text,equipped_theme text,avatar_updated_at timestamptz,badge_ids text[],monthly_xp bigint,monthly_stars bigint,rank bigint)
language sql stable set search_path = '' as $$
  with bounds as (
    select date_trunc('month', now() at time zone 'Asia/Kolkata')::date as first_day,
      (date_trunc('month',now() at time zone 'Asia/Kolkata')+interval '1 month')::date as next_day
  ), cohort as (
    select s.id,s.full_name from public.students v join public.students s
      on s.owner_id=v.owner_id and s.class_level=v.class_level and s.section=v.section and s.is_active
    where v.id=p_viewer and v.is_active
  ), checkin_groups as (
    select c.student_id,c.checkin_date,c.xp_awarded,c.checkin_date-(row_number() over(partition by c.student_id order by c.checkin_date))::integer as island
    from public.student_checkins c join cohort on cohort.id=c.student_id cross join bounds b
    where c.checkin_date>=b.first_day-6 and c.checkin_date<b.next_day
  ), checkins as (
    select g.*,row_number() over(partition by g.student_id,g.island order by g.checkin_date) as streak from checkin_groups g
  ), events as (
    select r.student_id,r.xp_awarded as xp,r.stars_awarded as stars from public.student_reward_events r join cohort on cohort.id=r.student_id cross join bounds b
    where r.created_at>=b.first_day::timestamp at time zone 'Asia/Kolkata' and r.created_at<b.next_day::timestamp at time zone 'Asia/Kolkata'
    union all
    select c.student_id,c.xp_awarded,4+case when c.streak>=7 then 6 when c.streak>=5 then 4 when c.streak>=3 then 3 else 0 end
    from checkins c cross join bounds b where c.checkin_date>=b.first_day
    union all
    select a.student_id,10+a.correct_count*2+case when a.correct_count=10 and a.total_count=10 then 10 else 0 end,
      2+case when a.correct_count>=8 then 3 else 0 end+case when a.correct_count=10 and a.total_count=10 then 3 else 0 end
    from public.daily_sprint_attempts a join cohort on cohort.id=a.student_id cross join bounds b
    where a.status='submitted' and a.correct_count is not null and a.submitted_at>=b.first_day::timestamp at time zone 'Asia/Kolkata' and a.submitted_at<b.next_day::timestamp at time zone 'Asia/Kolkata'
  ), badges as (
    select h.student_id,array_agg(h.badge_id order by h.stars_awarded desc,h.badge_id) as ids,sum(h.stars_awarded) as stars
    from public.student_badge_history h join cohort on cohort.id=h.student_id cross join bounds b where h.month_start=b.first_day group by h.student_id
  ), totals as (
    select e.student_id,sum(e.xp) as xp,sum(e.stars) as stars from events e group by e.student_id
  )
  select c.id,c.full_name,coalesce(p.xp,0),p.equipped_frame,p.equipped_banner,p.equipped_theme,a.updated_at,
    coalesce(b.ids,'{}'),coalesce(t.xp,0),coalesce(t.stars,0)+coalesce(b.stars,0),
    rank() over (order by coalesce(t.xp,0) desc,coalesce(t.stars,0)+coalesce(b.stars,0) desc)
  from cohort c left join public.student_progress p on p.student_id=c.id left join public.student_avatars a on a.student_id=c.id
  left join totals t on t.student_id=c.id left join badges b on b.student_id=c.id
  order by 11,c.full_name,c.id;
$$;

create function public.student_classmate_avatar(p_viewer uuid,p_peer uuid) returns bytea
language sql stable set search_path = '' as $$
  select a.avatar_png from public.students v join public.students s
    on s.owner_id=v.owner_id and s.class_level=v.class_level and s.section=v.section and s.is_active
  join public.student_avatars a on a.student_id=s.id
  where v.id=p_viewer and v.is_active and s.id=p_peer;
$$;

revoke all on function public.award_monthly_student_badges(uuid,uuid,text[]), public.record_reward_checkin(uuid,uuid), public.credit_student_sprint_progress(uuid,uuid,uuid), public.student_classmates_month(uuid), public.student_classmate_avatar(uuid,uuid) from public, anon, authenticated;
grant execute on function public.award_monthly_student_badges(uuid,uuid,text[]), public.record_reward_checkin(uuid,uuid), public.credit_student_sprint_progress(uuid,uuid,uuid), public.student_classmates_month(uuid), public.student_classmate_avatar(uuid,uuid) to service_role;

commit;
