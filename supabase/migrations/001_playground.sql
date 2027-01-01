begin;

create or replace function public.playground_access(p_user_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with actor as (select id, owner_id, class_level from public.students where id = p_user_id and is_active),
  exams as (
    select a.id, a.title, a.ends_at from actor s join public.assessment_assignments x on x.student_id = s.id
    join public.assessments a on a.id = x.assessment_id and a.owner_id = s.owner_id
    where (a.status = 'live' or (a.status = 'scheduled' and a.starts_at <= now()))
      and not a.results_released and (a.starts_at is null or a.starts_at <= now()) and (a.ends_at is null or a.ends_at > now())
      and not exists (select 1 from public.student_attempts t where t.assessment_id = a.id and t.student_id = s.id and (t.submitted_at is not null or t.status in ('submitted','awaiting_results','results_released','graded')))
  ), gates as (
    select exists(select 1 from actor) as active, coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'endsAt',ends_at) order by ends_at nulls last) from exams),'[]'::jsonb) as exams,
    exists(select 1 from actor s join public.daily_sprint_attempts a on a.student_id=s.id and a.owner_id=s.owner_id join public.daily_sprint_sets d on d.id=a.set_id and d.owner_id=s.owner_id and d.class_level=s.class_level where a.status='submitted' and a.submitted_at is not null and d.sprint_date=(now() at time zone 'Asia/Kolkata')::date) as completed
  ) select jsonb_build_object('active',active,'allowed',active and jsonb_array_length(exams)=0 and completed,'exams',exams,'sprintComplete',completed,'checkedAt',now()) from gates;
$$;

create or replace function public.can_enter_playground(p_user_id uuid) returns boolean
language sql stable security invoker set search_path = '' as $$ select coalesce((public.playground_access(p_user_id)->>'allowed')::boolean,false) $$;

create table if not exists public.playground_rooms (
  owner_id uuid not null,
  class_level integer not null,
  revision bigint not null default 0,
  channel_id uuid not null unique default gen_random_uuid(),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state)='object'),
  primary key (owner_id,class_level)
);

create table if not exists public.playground_profiles (
  student_id uuid primary key references public.students(id) on delete cascade,
  display_name text not null,
  gender text not null check (gender in ('male','female','neutral')),
  level integer not null check (level > 0),
  pet_id text check (pet_id in ('owl','dog','fox','parrot','bluebird','rabbit','otter','cat')),
  updated_at timestamptz not null default now()
);

create table if not exists public.playground_groups (
  id uuid primary key,
  owner_id uuid not null,
  class_level integer not null,
  admin_id uuid not null unique references public.students(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 32),
  topic text not null check (char_length(topic) <= 45),
  seats integer not null check (seats between 4 and 6),
  slot integer not null check (slot between 0 and 7),
  unique(owner_id,class_level,slot),
  foreign key(owner_id,class_level) references public.playground_rooms(owner_id,class_level) on delete cascade
);

create table if not exists public.group_members (
  group_id uuid not null references public.playground_groups(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  seat integer check (seat between 0 and 5),
  primary key(group_id,student_id),
  unique(group_id,seat), unique(student_id)
);
create table if not exists public.group_join_requests (
  group_id uuid not null references public.playground_groups(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  primary key(group_id,student_id)
);

create table if not exists public.friend_requests (
  sender_id uuid not null references public.students(id) on delete cascade,
  recipient_id uuid not null references public.students(id) on delete cascade,
  primary key(sender_id,recipient_id), check(sender_id <> recipient_id)
);
create table if not exists public.friendships (
  student_id uuid not null references public.students(id) on delete cascade,
  friend_id uuid not null references public.students(id) on delete cascade,
  primary key(student_id,friend_id), check(student_id < friend_id)
);

create table if not exists public.proximity_messages (
  id uuid primary key,
  sender_id uuid not null references public.students(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 200),
  sent_at timestamptz not null,
  recipients uuid[] not null
);
create table if not exists public.group_messages (
  id uuid primary key,
  group_id uuid not null references public.playground_groups(id) on delete cascade,
  sender_id uuid not null references public.students(id) on delete cascade,
  body text not null check(char_length(body) between 1 and 200),
  sent_at timestamptz not null
);
create table if not exists public.game_matches (
  id uuid primary key,
  owner_id uuid not null,
  class_level integer not null,
  host_id uuid not null references public.students(id) on delete cascade,
  guest_id uuid references public.students(id) on delete cascade,
  room_code text not null check (room_code ~ '^[A-F0-9]{8}$'),
  game_kind text not null check (game_kind in ('quiz','arena')),
  snapshot jsonb not null,
  unique(owner_id,class_level,room_code),
  foreign key(owner_id,class_level) references public.playground_rooms(owner_id,class_level) on delete cascade
);

alter table public.playground_groups
  add column if not exists pos_x integer generated always as ((array[-11,-19,11,19,-13,-20,-13,5])[slot+1]) stored,
  add column if not exists pos_z integer generated always as ((array[7,7,8,10,-9,-8,-17,-17])[slot+1]) stored,
  add column if not exists max_seats integer generated always as (seats) stored;
alter table public.game_matches drop constraint if exists game_matches_room_code_check;
alter table public.game_matches add constraint game_matches_room_code_check check (room_code ~ '^([A-Z0-9]{6}|[A-F0-9]{8})$');
alter table public.game_matches
  add column if not exists status text generated always as (snapshot->>'status') stored,
  add column if not exists turn_user_id uuid generated always as (
    case when game_kind = 'arena' and snapshot->>'status' = 'active'
      then case when (snapshot->>'turns')::integer % 2 = 0 then host_id else guest_id end end
  ) stored;

-- Student identity is a server-only signed portal cookie, not a Supabase user.
-- No browser role can read any raw room, chat, report, membership or match data.
do $$ declare relation text; begin
  foreach relation in array array['playground_rooms','playground_profiles','playground_groups','group_members','group_join_requests','friend_requests','friendships','proximity_messages','group_messages','game_matches'] loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on table public.%I from public, anon, authenticated',relation);
    execute format('grant select, insert, update, delete on table public.%I to service_role',relation);
  end loop;
end $$;

create or replace function public.playground_read_room(p_student uuid,p_owner uuid,p_class integer) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce((select jsonb_build_object('revision',r.revision,'state',r.state) from public.playground_rooms r where r.owner_id=p_owner and r.class_level=p_class),jsonb_build_object('revision',0,'state',null))
  where exists(select 1 from public.students s where s.id=p_student and s.owner_id=p_owner and s.class_level=p_class and s.is_active) and public.can_enter_playground(p_student);
$$;

create or replace function public.playground_commit_room(p_student uuid,p_owner uuid,p_class integer,p_revision bigint,p_state jsonb) returns text
language plpgsql security invoker set search_path = '' as $$
declare before_state jsonb; next_group jsonb; next_match jsonb; item jsonb; before_item jsonb; prior jsonb; current_revision bigint; actor_profile jsonb;
begin
  if not exists(select 1 from public.students s where s.id=p_student and s.owner_id=p_owner and s.class_level=p_class and s.is_active) or not public.can_enter_playground(p_student) then return 'locked'; end if;
  insert into public.playground_rooms(owner_id,class_level) values(p_owner,p_class) on conflict do nothing;
  select revision,state into current_revision,before_state from public.playground_rooms where owner_id=p_owner and class_level=p_class for update;
  if current_revision <> p_revision then return 'conflict'; end if;
  if not public.can_enter_playground(p_student) then return 'locked'; end if;

  select value into actor_profile from jsonb_array_elements(p_state->'players') where value->>'userId'=p_student::text;
  if actor_profile is not null then
    insert into public.playground_profiles(student_id,display_name,gender,level,pet_id)
    values(p_student,actor_profile->>'displayName',actor_profile->>'gender',(actor_profile->>'level')::integer,actor_profile->>'petId')
    on conflict(student_id) do update set display_name=excluded.display_name,gender=excluded.gender,level=excluded.level,pet_id=excluded.pet_id,updated_at=now()
    where (playground_profiles.display_name,playground_profiles.gender,playground_profiles.level,playground_profiles.pet_id)
      is distinct from (excluded.display_name,excluded.gender,excluded.level,excluded.pet_id);
  end if;

  if (before_state->'groups') is distinct from (p_state->'groups') then
    delete from public.playground_groups g where g.owner_id=p_owner and g.class_level=p_class and not exists(select 1 from jsonb_array_elements(p_state->'groups') j where j->>'id'=g.id::text);
    for next_group in select value from jsonb_array_elements(p_state->'groups') loop
      select value into prior from jsonb_array_elements(before_state->'groups') where value->>'id'=next_group->>'id';
      if prior is not distinct from next_group then continue; end if;
      insert into public.playground_groups(id,owner_id,class_level,admin_id,name,topic,seats,slot)
      values((next_group->>'id')::uuid,p_owner,p_class,(next_group->>'adminId')::uuid,next_group->>'name',next_group->>'topic',(next_group->>'seats')::integer,(next_group->>'slot')::integer) on conflict(id) do nothing;
      delete from public.group_members where group_id=(next_group->>'id')::uuid;
      insert into public.group_members(group_id,student_id,seat) select (next_group->>'id')::uuid,(value->>'id')::uuid,(value->>'seat')::integer from jsonb_array_elements(next_group->'members');
      delete from public.group_join_requests where group_id=(next_group->>'id')::uuid;
      insert into public.group_join_requests(group_id,student_id) select (next_group->>'id')::uuid,(value->>'id')::uuid from jsonb_array_elements(next_group->'requests');
    end loop;
  end if;

  if (before_state->'requests') is distinct from (p_state->'requests') then
    for before_item in select value from jsonb_array_elements(before_state->'requests') where not (p_state->'requests' @> jsonb_build_array(value)) loop
      delete from public.friend_requests where sender_id=(before_item->>'from')::uuid and recipient_id=(before_item->>'to')::uuid;
    end loop;
    insert into public.friend_requests(sender_id,recipient_id)
      select (value->>'from')::uuid,(value->>'to')::uuid from jsonb_array_elements(p_state->'requests') on conflict do nothing;
  end if;
  if (before_state->'friends') is distinct from (p_state->'friends') then
    insert into public.friendships(student_id,friend_id)
      select least((value->>'from')::uuid,(value->>'to')::uuid), greatest((value->>'from')::uuid,(value->>'to')::uuid) from jsonb_array_elements(p_state->'friends') on conflict do nothing;
  end if;

  if (before_state->'messages') is distinct from (p_state->'messages') then
    for before_item in select old_message from jsonb_array_elements(before_state->'messages') old_message where not exists(select 1 from jsonb_array_elements(p_state->'messages') fresh where fresh->>'id'=old_message->>'id') loop
      delete from public.proximity_messages where id=(before_item->>'id')::uuid;
      delete from public.group_messages where id=(before_item->>'id')::uuid;
    end loop;
    for item in select value from jsonb_array_elements(p_state->'messages') where not (coalesce(before_state->'messages','[]'::jsonb) @> jsonb_build_array(value)) loop
      if item->>'groupId' is null then
        insert into public.proximity_messages(id,sender_id,body,sent_at,recipients)
        values((item->>'id')::uuid,(item->>'senderId')::uuid,item->>'body',to_timestamp((item->>'sentAt')::double precision / 1000),array(select value::uuid from jsonb_array_elements_text(item->'recipients'))) on conflict do nothing;
      elsif exists(select 1 from public.group_members where group_id=(item->>'groupId')::uuid and student_id=(item->>'senderId')::uuid) then
        insert into public.group_messages(id,group_id,sender_id,body,sent_at)
        values((item->>'id')::uuid,(item->>'groupId')::uuid,(item->>'senderId')::uuid,item->>'body',to_timestamp((item->>'sentAt')::double precision / 1000)) on conflict do nothing;
      end if;
    end loop;
  end if;

  if (before_state->'matches') is distinct from (p_state->'matches') then
    delete from public.game_matches g where g.owner_id=p_owner and g.class_level=p_class and not exists(select 1 from jsonb_array_elements(p_state->'matches') j where j->>'id'=g.id::text);
    for next_match in select value from jsonb_array_elements(p_state->'matches') loop
      insert into public.game_matches(id,owner_id,class_level,host_id,guest_id,room_code,game_kind,snapshot)
      values((next_match->>'id')::uuid,p_owner,p_class,(next_match->>'host')::uuid,(next_match->>'guest')::uuid,next_match->>'code',next_match->>'kind',next_match)
      on conflict(id) do update set guest_id=excluded.guest_id,snapshot=excluded.snapshot where game_matches.snapshot is distinct from excluded.snapshot;
    end loop;
  end if;
  update public.playground_rooms set revision=revision+1,state=p_state where owner_id=p_owner and class_level=p_class;
  return (select 'playground:' || r.channel_id::text from public.playground_rooms r where r.owner_id=p_owner and r.class_level=p_class);
end;
$$;

do $$ begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'playground_listener') then
    create role playground_listener nologin noinherit;
  end if;
end $$;
grant playground_listener to authenticator;
grant usage on schema public, realtime to playground_listener;
grant select on realtime.messages to playground_listener;

-- Broadcast only an invalidation. Never add raw room, game, or chat state to the Realtime publication.
create or replace function public.playground_realtime_allowed(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.playground_rooms r join public.students s on s.owner_id=r.owner_id and s.class_level=r.class_level
    where p_topic='playground:' || r.channel_id::text and s.id=auth.uid() and s.is_active and public.can_enter_playground(s.id));
$$;
revoke all on function public.playground_realtime_allowed(text) from public,anon,authenticated;
grant execute on function public.playground_realtime_allowed(text) to playground_listener;
drop policy if exists playground_receive_revisions on realtime.messages;
create policy playground_receive_revisions on realtime.messages for select to playground_listener
  using (extension='broadcast' and public.playground_realtime_allowed(realtime.topic()));

create or replace function public.playground_broadcast_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform realtime.send(jsonb_build_object('revision',new.revision),'changed','playground:' || new.channel_id::text,true);
  exception when others then
    raise warning 'Playground Realtime notification failed [%]: %', sqlstate, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.playground_broadcast_revision() from public,anon,authenticated;
grant execute on function public.playground_broadcast_revision() to service_role;
drop trigger if exists playground_room_changed on public.playground_rooms;
create trigger playground_room_changed after update of revision on public.playground_rooms
for each row execute function public.playground_broadcast_revision();

revoke all on function public.playground_access(uuid), public.can_enter_playground(uuid), public.playground_read_room(uuid,uuid,integer), public.playground_commit_room(uuid,uuid,integer,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.playground_access(uuid), public.can_enter_playground(uuid), public.playground_read_room(uuid,uuid,integer), public.playground_commit_room(uuid,uuid,integer,bigint,jsonb) to service_role;
commit;
