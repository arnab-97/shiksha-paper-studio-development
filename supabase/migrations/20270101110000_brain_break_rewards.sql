begin;

alter table public.student_reward_events drop constraint student_reward_events_event_type_check;
alter table public.student_reward_events add constraint student_reward_events_event_type_check
  check (event_type in ('exam-submitted','exam-strong-score','typing-practice','storybook-complete','brain-break'));

create table public.brain_break_levels (
  student_id uuid not null references public.students(id) on delete cascade,
  game text not null check (game in ('riddle','pattern','memory')),
  chapter smallint not null check (chapter between 1 and 6),
  position smallint not null check (position between 1 and 10),
  tier smallint not null default 0 check (tier between 0 and 3),
  started boolean not null default false,
  skipped boolean not null default false,
  primary key (student_id, game, chapter, position)
);

create table public.brain_break_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  owner_id uuid not null,
  level_id text not null check (level_id ~ '^(riddle|pattern|memory)-(0[1-9]|[1-4][0-9]|50|ny-(0[1-9]|10))$'),
  seed bigint not null check (seed between 0 and 4294967295),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  receipt_kind text check (receipt_kind in ('first','improvement','none')),
  xp_awarded smallint check (xp_awarded between 0 and 20),
  stars_awarded smallint check (stars_awarded between 0 and 20)
);
create index brain_break_attempt_limits_idx on public.brain_break_attempts (student_id, started_at desc);

alter table public.brain_break_levels enable row level security;
alter table public.brain_break_attempts enable row level security;
revoke all on public.brain_break_attempts, public.brain_break_levels from public, anon, authenticated;
grant select, insert, update, delete on public.brain_break_attempts, public.brain_break_levels to service_role;

create function public.brain_break_actor_allowed(p_student uuid, p_owner uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.students where id = p_student and owner_id = p_owner and is_active)
    and not exists (select 1 from public.student_attempts where student_id = p_student and status = 'in_progress');
$$;

create function public.brain_break_eligible(p_student uuid, p_game text, p_chapter integer, p_position integer) returns boolean
language sql stable set search_path = '' as $$
  select p_game in ('riddle','pattern','memory') and p_chapter between 1 and 6 and p_position between 1 and 10
    and case when p_chapter = 6 then now() >= '2027-01-01 00:00:00+05:30'::timestamptz and now() < '2027-02-01 00:00:00+05:30'::timestamptz
      else not exists (
        select 1 from pg_catalog.generate_series(1, p_chapter - 1) as earlier(chapter)
        where (select count(*) from public.brain_break_levels
          where student_id = p_student and game = p_game and chapter = earlier.chapter and tier > 0) < 7
      ) end
    and (select count(*) from public.brain_break_levels
      where student_id = p_student and game = p_game and chapter = p_chapter and position < p_position and (tier > 0 or skipped)) = p_position - 1;
$$;

create function public.brain_break_level_key(p_game text, p_chapter integer, p_position integer) returns text
language sql immutable set search_path = '' as $$
  select p_game || '-' || case when p_chapter = 6 then 'ny-' || lpad(p_position::text,2,'0') else lpad(((p_chapter - 1) * 10 + p_position)::text,2,'0') end;
$$;

create function public.brain_break_start(p_student uuid, p_owner uuid, p_game text, p_chapter integer, p_position integer, p_seed bigint) returns jsonb
language plpgsql set search_path = '' as $$
declare
  a public.brain_break_attempts%rowtype;
  starts_minute integer;
  starts_day integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text, 765354));
  if not public.brain_break_actor_allowed(p_student,p_owner) then return jsonb_build_object('error','forbidden'); end if;
  if not public.brain_break_eligible(p_student,p_game,p_chapter,p_position) then return jsonb_build_object('error','locked'); end if;
  select count(*) filter (where started_at >= now() - interval '1 minute'), count(*) into starts_minute, starts_day
  from public.brain_break_attempts where student_id = p_student and started_at >= now() - interval '1 day';
  if starts_minute >= 12 or starts_day >= 160 then return jsonb_build_object('error','limited'); end if;
  delete from public.brain_break_attempts where student_id = p_student and started_at < now() - interval '7 days';
  insert into public.brain_break_attempts (student_id, owner_id, level_id, seed)
    values (p_student,p_owner,public.brain_break_level_key(p_game,p_chapter,p_position),p_seed) returning * into a;
  insert into public.brain_break_levels (student_id,game,chapter,position,started)
    values(p_student,p_game,p_chapter,p_position,true)
    on conflict (student_id,game,chapter,position) do update set started = true;
  return jsonb_build_object('id',a.id,'seed',a.seed,'startedAt',a.started_at);
end;
$$;

create function public.brain_break_skip(p_student uuid, p_owner uuid, p_game text, p_chapter integer, p_position integer) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text, 765354));
  if not public.brain_break_actor_allowed(p_student,p_owner) or p_position >= 10
    or not public.brain_break_eligible(p_student,p_game,p_chapter,p_position) then return false; end if;
  if exists (select 1 from public.brain_break_levels where student_id=p_student and game=p_game and chapter=p_chapter and position=p_position and skipped) then return true; end if;
  if (select count(*) from public.brain_break_levels where student_id=p_student and game=p_game and chapter=p_chapter and skipped and tier=0) >= 3 then return false; end if;
  update public.brain_break_levels set skipped=true where student_id=p_student and game=p_game and chapter=p_chapter and position=p_position and started and tier=0;
  return found;
end;
$$;

create function public.brain_break_finish(p_student uuid, p_owner uuid, p_attempt uuid, p_game text, p_chapter integer, p_position integer, p_tier integer) returns jsonb
language plpgsql set search_path = '' as $$
declare
  a public.brain_break_attempts%rowtype;
  old_tier integer;
  xp_credit integer := 0;
  star_credit integer := 0;
  grant_kind text := 'none';
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text, 765354));
  if not public.brain_break_actor_allowed(p_student,p_owner) then return jsonb_build_object('error','forbidden'); end if;
  select * into a from public.brain_break_attempts where id=p_attempt and student_id=p_student and owner_id=p_owner;
  if not found then return jsonb_build_object('error','missing'); end if;
  if a.finished_at is not null then return jsonb_build_object('kind',a.receipt_kind,'xp',a.xp_awarded,'stars',a.stars_awarded); end if;
  if p_tier not between 1 and 3 or p_tier is null or a.started_at + interval '30 minutes' <= clock_timestamp()
    or a.level_id <> public.brain_break_level_key(p_game,p_chapter,p_position)
    or not public.brain_break_eligible(p_student,p_game,p_chapter,p_position) then return jsonb_build_object('error','expired'); end if;
  select tier into old_tier from public.brain_break_levels where student_id=p_student and game=p_game and chapter=p_chapter and position=p_position and started;
  if not found then return jsonb_build_object('error','missing'); end if;
  if old_tier = 0 then
    xp_credit := case when p_position = 10 then 12 else 6 end;
    star_credit := case when p_position = 10 then 5 else 2 end;
    grant_kind := 'first';
  elsif p_tier > old_tier then
    xp_credit := 2 * (p_tier - old_tier);
    star_credit := p_tier - old_tier;
    grant_kind := 'improvement';
  end if;
  if p_tier > old_tier then
    insert into public.student_reward_events(student_id,owner_id,event_type,source_id,stars_awarded,xp_awarded)
      values (p_student,p_owner,'brain-break',p_attempt::text,star_credit,xp_credit);
    insert into public.student_progress as progress(student_id,owner_id,xp,stars)
      values (p_student,p_owner,xp_credit,star_credit)
      on conflict (student_id) do update set xp=progress.xp + excluded.xp,stars=progress.stars + excluded.stars,updated_at=clock_timestamp();
    update public.brain_break_levels set tier=p_tier where student_id=p_student and game=p_game and chapter=p_chapter and position=p_position;
  end if;
  update public.brain_break_attempts set finished_at=clock_timestamp(),receipt_kind=grant_kind,xp_awarded=xp_credit,stars_awarded=star_credit where id=p_attempt;
  return jsonb_build_object('kind',grant_kind,'xp',xp_credit,'stars',star_credit);
end;
$$;

revoke all on function public.brain_break_actor_allowed(uuid,uuid), public.brain_break_eligible(uuid,text,integer,integer), public.brain_break_level_key(text,integer,integer), public.brain_break_start(uuid,uuid,text,integer,integer,bigint), public.brain_break_skip(uuid,uuid,text,integer,integer), public.brain_break_finish(uuid,uuid,uuid,text,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.brain_break_actor_allowed(uuid,uuid), public.brain_break_eligible(uuid,text,integer,integer), public.brain_break_level_key(text,integer,integer), public.brain_break_start(uuid,uuid,text,integer,integer,bigint), public.brain_break_skip(uuid,uuid,text,integer,integer), public.brain_break_finish(uuid,uuid,uuid,text,integer,integer,integer) to service_role;

commit;
