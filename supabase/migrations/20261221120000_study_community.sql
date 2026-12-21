begin;

create schema study_community;
revoke all on schema study_community from public, anon, authenticated, service_role;

create table study_community.members (
  id uuid primary key default gen_random_uuid(),
  alias text unique not null default ('Study member ' || upper(left(replace(gen_random_uuid()::text, '-', ''), 12))),
  student_id uuid unique references public.students(id) on delete set null,
  teacher_id uuid unique references auth.users(id) on delete set null,
  role text not null check (role in ('student', 'teacher')),
  enabled boolean not null default true,
  moderator boolean not null default false,
  safeguarding boolean not null default false,
  next_submission_at timestamptz,
  check ((role = 'student' and teacher_id is null and not moderator and not safeguarding) or (role = 'teacher' and student_id is null))
);

create table study_community.items (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references study_community.members(id),
  thread_id uuid references study_community.items(id),
  parent_id uuid references study_community.items(id),
  depth smallint not null check (depth between 0 and 2),
  current_revision uuid not null,
  published_at timestamptz,
  removed_at timestamptz,
  check ((depth = 0) = (parent_id is null) and (depth = 0) = (thread_id is null))
);

create table study_community.revisions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references study_community.items(id),
  author_id uuid not null references study_community.members(id),
  request_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz,
  status text not null default 'checking' check (status in ('checking','review','changes','published','superseded','removed')),
  reason text,
  title text check (char_length(title) between 1 and 140),
  body text check (char_length(body) between 1 and 2500),
  subject text check (subject in ('Math','Science','Languages','Social studies','Other')),
  kind text check (kind in ('Question','Study idea','Study tip')),
  unique (author_id, request_id),
  unique (id, item_id)
);
alter table study_community.items add foreign key (current_revision, id) references study_community.revisions(id, item_id) deferrable initially deferred;

create table study_community.jobs (
  revision_id uuid primary key references study_community.revisions(id) on delete cascade,
  attempts smallint not null default 0,
  claim_id uuid,
  dispatch_after timestamptz not null default '-infinity',
  available_at timestamptz not null default clock_timestamp(),
  finished boolean not null default false
);

create table study_community.audit (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references study_community.items(id),
  revision_id uuid not null references study_community.revisions(id),
  reviewer_id uuid references study_community.members(id),
  decision text not null,
  reason text not null,
  created_at timestamptz not null default clock_timestamp()
);

create table study_community.likes (
  item_id uuid not null references study_community.items(id),
  member_id uuid not null references study_community.members(id),
  primary key (item_id, member_id)
);

create table study_community.reports (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references study_community.items(id),
  revision_id uuid not null references study_community.revisions(id),
  reporter_id uuid not null references study_community.members(id),
  reason text not null check (reason in ('privacy','bullying','unsafe','off_topic','other')),
  status text not null default 'open' check (status in ('open','dismissed','removed','escalated','acknowledged')),
  created_at timestamptz not null default clock_timestamp(),
  unique (revision_id, reporter_id)
);

create table study_community.notices (
  id uuid primary key default gen_random_uuid(),
  item_id uuid unique not null references study_community.items(id),
  audience uuid[] not null,
  created_at timestamptz not null
);

create table study_community.receipts (
  notice_id uuid not null references study_community.notices(id),
  member_id uuid not null references study_community.members(id),
  read_at timestamptz not null default clock_timestamp(),
  primary key (notice_id, member_id)
);

create table study_community.drafts (
  member_id uuid not null references study_community.members(id),
  context_id uuid not null,
  payload jsonb not null check (octet_length(payload::text) <= 16000),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (member_id, context_id)
);

create index on study_community.items (published_at desc, id desc) where depth = 0 and removed_at is null;
create index on study_community.items (parent_id, published_at, id) where removed_at is null;
create index on study_community.revisions (author_id, created_at desc, id desc);
create index on study_community.revisions (created_at, id) where status = 'review';
create index on study_community.jobs (available_at, revision_id) where not finished;
create index on study_community.reports (created_at, id) where status in ('open','escalated');
create index on study_community.notices (created_at desc, id desc);

alter table study_community.members enable row level security;
alter table study_community.items enable row level security;
alter table study_community.revisions enable row level security;
alter table study_community.jobs enable row level security;
alter table study_community.audit enable row level security;
alter table study_community.likes enable row level security;
alter table study_community.reports enable row level security;
alter table study_community.notices enable row level security;
alter table study_community.receipts enable row level security;
alter table study_community.drafts enable row level security;
revoke all on all tables in schema study_community from public, anon, authenticated, service_role;

create view study_community.active_members as
  select m.* from study_community.members m
  left join public.students s on s.id = m.student_id
  left join auth.users u on u.id = m.teacher_id
  where m.enabled and ((m.role = 'student' and s.is_active)
    or (m.role = 'teacher' and u.id is not null and u.deleted_at is null and coalesce(u.banned_until <= now(), true)));

create function study_community.actor(p_role text, p_account uuid) returns study_community.members
language sql stable set search_path = '' as $$
  select m.* from study_community.active_members m where m.role = p_role
    and case when p_role = 'student' then m.student_id else m.teacher_id end = p_account
$$;

create view study_community.visible as
  select i.* from study_community.items i
  join study_community.revisions v on v.id = i.current_revision and v.status = 'published'
  left join study_community.items p on p.id = i.parent_id
  left join study_community.items t on t.id = i.thread_id
  where i.published_at is not null and i.removed_at is null
    and (i.parent_id is null or (p.published_at is not null and p.removed_at is null))
    and (i.thread_id is null or (t.published_at is not null and t.removed_at is null));

create function study_community.record(p_item uuid, p_revision uuid, p_reviewer uuid, p_decision text, p_reason text) returns void
language sql set search_path = '' as $$
  insert into study_community.audit(item_id, revision_id, reviewer_id, decision, reason)
    values (p_item, p_revision, p_reviewer, p_decision, p_reason)
$$;

create function study_community.publish(p_item uuid, p_revision uuid, p_reviewer uuid, p_reason text) returns boolean
language plpgsql set search_path = '' as $$
declare i study_community.items; timestamp_now timestamptz := clock_timestamp();
begin
  select * into i from study_community.items where id = p_item;
  if i.current_revision is distinct from p_revision or i.removed_at is not null
    or not exists (select 1 from study_community.active_members where id = i.author_id)
    or (i.parent_id is not null and not exists (select 1 from study_community.visible where id = i.parent_id)) then
    return false;
  end if;
  update study_community.revisions set status = 'published', reason = null, decided_at = timestamp_now
    where id = p_revision and status in ('checking','review') and reason is distinct from 'privacy' and reason is distinct from 'link' and body is not null;
  if not found then return false; end if;
  update study_community.items set published_at = timestamp_now where id = p_item;
  perform study_community.record(p_item, p_revision, p_reviewer, 'published', p_reason);
  if i.depth = 0 then
    insert into study_community.notices(item_id, audience, created_at)
    select p_item, coalesce(array_agg(id), '{}'::uuid[]), timestamp_now from study_community.active_members
    on conflict (item_id) do nothing;
  end if;
  return true;
end;
$$;

create function public.study_community_submit(p_role text, p_account uuid, p_request uuid, p_target uuid, p_edit uuid, p_title text, p_body text, p_subject text, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  m study_community.members;
  i study_community.items;
  prior study_community.revisions;
  r uuid := gen_random_uuid();
  item_id uuid := gen_random_uuid();
  root_id uuid;
  parent_id uuid;
  depth smallint := 0;
  retry_at timestamptz;
  parent_depth smallint;
begin
  m := study_community.actor(p_role, p_account);
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  perform pg_advisory_xact_lock(hashtextextended(m.id::text, 0));
  m := study_community.actor(p_role, p_account);
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  select * into prior from study_community.revisions where author_id = m.id and request_id = p_request;
  if found then return jsonb_build_object('itemId',prior.item_id,'revisionId',prior.id,'retryAt',m.next_submission_at); end if;
  if p_request is null or p_body is null or char_length(btrim(p_body)) not between 1 and 2500 or (p_edit is not null and p_target is not null) then
    return jsonb_build_object('error','invalid');
  end if;
  if p_edit is not null then
    select * into i from study_community.items where id = p_edit and author_id = m.id;
    if not found then return jsonb_build_object('error','not_found'); end if;
    perform 1 from study_community.items where id = coalesce(i.thread_id, i.id) for update;
    select * into i from study_community.items where id = p_edit;
    if i.published_at is not null or i.removed_at is not null or not exists (
      select 1 from study_community.revisions where id = i.current_revision and status in ('review','changes')
    ) then return jsonb_build_object('error','stale'); end if;
    item_id := i.id; root_id := i.thread_id; parent_id := i.parent_id; depth := i.depth;
  elsif p_target is not null then
    select coalesce(v.thread_id, v.id) into root_id from study_community.visible v where v.id = p_target;
    if not found then return jsonb_build_object('error','not_found'); end if;
    perform 1 from study_community.items where id = root_id for update;
    select v.depth into parent_depth from study_community.visible v where v.id = p_target;
    if not found then return jsonb_build_object('error','not_found'); end if;
    if parent_depth >= 2 then return jsonb_build_object('error','invalid'); end if;
    depth := parent_depth + 1; parent_id := p_target;
  end if;
  if parent_id is not null and not exists (select 1 from study_community.visible v where v.id = parent_id) then return jsonb_build_object('error','not_found'); end if;
  if depth = 0 then
    if p_title is null or char_length(btrim(p_title)) not between 1 and 140 or p_subject is null or p_kind is null
      or p_subject not in ('Math','Science','Languages','Social studies','Other') or p_kind not in ('Question','Study idea','Study tip') then
      return jsonb_build_object('error','invalid');
    end if;
  elsif p_title is not null or p_kind is not null or p_subject is not null then return jsonb_build_object('error','invalid');
  end if;
  if m.next_submission_at > clock_timestamp() then return jsonb_build_object('error','cooldown','retryAt',m.next_submission_at); end if;
  retry_at := clock_timestamp() + case when m.role = 'student' then interval '15 minutes' else interval '15 seconds' end;
  update study_community.members set next_submission_at = retry_at where id = m.id;
  if p_edit is null then
    insert into study_community.items(id,author_id,thread_id,parent_id,depth,current_revision) values(item_id,m.id,root_id,parent_id,depth,r);
  else
    update study_community.revisions set status = 'superseded', decided_at = clock_timestamp() where id = i.current_revision;
    update study_community.jobs set finished = true, claim_id = null where revision_id = i.current_revision;
    perform study_community.record(item_id, i.current_revision, m.id, 'superseded', 'edited');
    update study_community.items set current_revision = r where id = item_id;
  end if;
  insert into study_community.revisions(id,item_id,author_id,request_id,title,body,subject,kind)
    values(r,item_id,m.id,p_request,btrim(p_title),btrim(p_body),p_subject,p_kind);
  insert into study_community.jobs(revision_id) values (r);
  delete from study_community.drafts where member_id = m.id and context_id = coalesce(p_edit, p_target, '00000000-0000-0000-0000-000000000000'::uuid);
  return jsonb_build_object('itemId',item_id,'revisionId',r,'retryAt',retry_at);
end;
$$;

create function public.study_community_interact(p_role text, p_account uuid, p_item uuid, p_action text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m study_community.members := study_community.actor(p_role, p_account); i study_community.items;
begin
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  select * into i from study_community.visible where id = p_item;
  if not found then return jsonb_build_object('error','not_found'); end if;
  perform 1 from study_community.items where id = coalesce(i.thread_id,i.id) for update;
  select * into i from study_community.visible where id = p_item;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if p_action = 'report' and p_reason in ('privacy','bullying','unsafe','off_topic','other') then
    perform pg_advisory_xact_lock(hashtextextended(m.id::text, 1));
    if (select count(*) from study_community.reports where reporter_id = m.id and created_at > now() - interval '15 minutes') >= 8 then return jsonb_build_object('error','too_many_reports'); end if;
    insert into study_community.reports(item_id,revision_id,reporter_id,reason) values(i.id,i.current_revision,m.id,p_reason) on conflict do nothing;
  elsif p_action in ('like','unlike') and i.depth = 0 then
    if p_action = 'like' then insert into study_community.likes values(i.id,m.id) on conflict do nothing;
    else delete from study_community.likes where item_id = i.id and member_id = m.id; end if;
  else return jsonb_build_object('error','invalid'); end if;
  return jsonb_build_object('ok',true);
end;
$$;

create function public.study_community_review(p_role text, p_account uuid, p_revision uuid, p_report uuid, p_action text, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m study_community.members := study_community.actor(p_role, p_account); i study_community.items; r study_community.revisions; report_row study_community.reports;
begin
  if m.id is null or (p_action = 'acknowledge' and not m.safeguarding) or (p_action is distinct from 'acknowledge' and not m.moderator) then return jsonb_build_object('error','forbidden'); end if;
  select * into r from study_community.revisions where id = p_revision;
  select * into i from study_community.items where id = r.item_id;
  if not found then return jsonb_build_object('error','stale'); end if;
  perform 1 from study_community.items where id = coalesce(i.thread_id,i.id) for update;
  select * into i from study_community.items where id = r.item_id;
  select * into r from study_community.revisions where id = p_revision;
  if i.current_revision <> r.id then return jsonb_build_object('error','stale'); end if;
  if i.author_id = m.id then return jsonb_build_object('error','forbidden'); end if;
  if p_report is not null then
    select * into report_row from study_community.reports where id = p_report and revision_id = r.id;
    if not found then return jsonb_build_object('error','stale'); end if;
    if p_action = 'acknowledge' and report_row.status = 'escalated' then
      update study_community.reports set status = 'acknowledged' where id = p_report;
    elsif p_action in ('remove','escalate','dismiss') and report_row.status = 'open' then
      if p_action <> 'dismiss' then
        update study_community.items set removed_at = coalesce(removed_at,clock_timestamp()) where id = i.id;
        update study_community.revisions set status = 'removed', reason = 'removed', decided_at = clock_timestamp() where id = r.id and status <> 'removed';
      end if;
      update study_community.reports set status = case p_action when 'escalate' then 'escalated' when 'remove' then 'removed' else 'dismissed' end where id = p_report;
    else return jsonb_build_object('error','stale'); end if;
    perform study_community.record(i.id,r.id,m.id,p_action,report_row.reason);
  elsif r.status = 'review' and i.removed_at is null then
    if p_action = 'approve' then
      if not study_community.publish(i.id,r.id,m.id,'teacher_approved') then return jsonb_build_object('error','stale'); end if;
    elsif p_action = 'decline' and p_reason in ('privacy','bullying','unsafe','off_topic','clarity') then
      update study_community.revisions set status = 'changes', reason = p_reason, decided_at = clock_timestamp() where id = r.id;
      perform study_community.record(i.id,r.id,m.id,'declined',p_reason);
    elsif p_action = 'escalate' then
      update study_community.items set removed_at = clock_timestamp() where id = i.id;
      update study_community.revisions set status = 'removed', reason = 'removed', decided_at = clock_timestamp() where id = r.id;
      insert into study_community.reports(item_id,revision_id,reporter_id,reason,status) values(i.id,r.id,m.id,'unsafe','escalated');
      perform study_community.record(i.id,r.id,m.id,'escalate','unsafe');
    else return jsonb_build_object('error','invalid'); end if;
  else return jsonb_build_object('error','stale'); end if;
  return jsonb_build_object('ok',true);
end;
$$;

revoke all on function public.study_community_submit(text,uuid,uuid,uuid,uuid,text,text,text,text), public.study_community_interact(text,uuid,uuid,text,text), public.study_community_review(text,uuid,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.study_community_submit(text,uuid,uuid,uuid,uuid,text,text,text,text), public.study_community_interact(text,uuid,uuid,text,text), public.study_community_review(text,uuid,uuid,uuid,text,text) to service_role;
commit;
