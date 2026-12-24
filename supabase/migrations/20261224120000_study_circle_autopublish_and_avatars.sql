begin;

-- Study Circle: AI review approves genuine study content automatically and only
-- sends content that is clearly abusive, unsafe, or spam to teacher review.
alter table study_community.review_settings alter column enabled set default true;
update study_community.review_settings set enabled = true where singleton;

create or replace function public.study_community_finish(p_revision uuid, p_claim uuid, p_verdict text) returns text
language plpgsql security definer set search_path = '' as $$
declare j study_community.jobs; i study_community.items; r study_community.revisions; status_value text; reason_value text;
begin
  if p_verdict is null or p_verdict not in ('pass','approve','abusive','bullying','unsafe','spam','off_topic',
    'privacy','link','privacy_uncertain','uncertain','failure','manual_only') then return 'invalid'; end if;
  select * into r from study_community.revisions where id = p_revision;
  select * into i from study_community.items where id = r.item_id;
  if not found then return 'done'; end if;
  perform 1 from study_community.items where id = coalesce(i.thread_id,i.id) for update;
  select * into i from study_community.items where id = r.item_id;
  select * into r from study_community.revisions where id = p_revision;
  select * into j from study_community.jobs where revision_id = p_revision for update;
  if not found or j.finished or p_claim is null or j.claim_id is distinct from p_claim or i.current_revision <> p_revision or r.status <> 'checking' then return 'done'; end if;
  if p_verdict = 'failure' and j.attempts < 3 then
    update study_community.jobs set available_at = clock_timestamp() + interval '15 seconds',claim_id = null where revision_id = p_revision;
    return 'retry';
  end if;
  if p_verdict in ('pass','approve') then
    if not study_community.publish(i.id,r.id,null,'ai_pass') then status_value := 'changes'; reason_value := 'unavailable'; end if;
  else
    status_value := 'review';
    reason_value := case p_verdict
      when 'abusive' then 'abusive'
      when 'bullying' then 'abusive'
      when 'unsafe' then 'unsafe'
      when 'spam' then 'spam'
      when 'off_topic' then 'spam'
      when 'privacy' then 'privacy'
      when 'link' then 'link'
      when 'privacy_uncertain' then 'privacy_uncertain'
      when 'uncertain' then 'uncertain'
      else 'ai_unavailable'
    end;
  end if;
  if status_value is not null then
    update study_community.revisions set status = status_value,reason = reason_value,decided_at = clock_timestamp() where id = p_revision;
    perform study_community.record(i.id,r.id,null,status_value,reason_value);
  end if;
  update study_community.jobs set finished = true,claim_id = null where revision_id = p_revision;
  return 'done';
end;
$$;

create or replace function public.study_community_finish_review(p_revision uuid, p_claim uuid, p_verdict text, p_local boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare applied text; root_id uuid;
begin
  select coalesce(i.thread_id,i.id) into root_id from study_community.revisions r join study_community.items i on i.id = r.item_id where r.id = p_revision;
  if not found then return 'done'; end if;
  perform 1 from study_community.items where id = root_id for update;
  if p_claim is null or not exists (select 1 from study_community.jobs where revision_id = p_revision and claim_id = p_claim and not finished) then return 'done'; end if;
  applied := public.study_community_finish(p_revision,p_claim,p_verdict);
  if applied = 'done' and p_verdict in ('failure','manual_only') then
    -- The AI could not finish. Keep the text private and return it to the author instead of the teacher queue.
    update study_community.revisions set status = 'changes', reason = 'ai_unavailable', decided_at = clock_timestamp()
      where id = p_revision and status = 'review' and reason = 'ai_unavailable';
  end if;
  return applied;
end;
$$;

create or replace function public.study_community_decide_review(p_role text, p_account uuid, p_revision uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare member study_community.members := study_community.actor(p_role,p_account); reason_value text;
begin
  if member.id is null or member.role <> 'teacher' or not member.moderator then return jsonb_build_object('error','forbidden'); end if;
  if p_action not in ('approve','decline') or p_action is null then return jsonb_build_object('error','invalid'); end if;
  select case reason
      when 'privacy_uncertain' then 'privacy'
      when 'link' then 'privacy'
      when 'privacy' then 'privacy'
      when 'abusive' then 'bullying'
      when 'bullying' then 'bullying'
      when 'unsafe' then 'unsafe'
      when 'spam' then 'off_topic'
      when 'off_topic' then 'off_topic'
      else 'clarity'
    end
    into reason_value from study_community.revisions where id = p_revision and status = 'review';
  return public.study_community_review(p_role,p_account,p_revision,null,p_action,coalesce(reason_value,'clarity'));
end;
$$;

-- Author profile pictures for Study Circle posts and comments.
create function study_community.avatar_version(p_member uuid) returns text
language sql stable set search_path = '' as $$
  select (extract(epoch from a.updated_at) * 1000)::bigint::text
  from study_community.members m
  join public.student_avatars a on a.student_id = m.student_id
  where m.id = p_member
$$;

create or replace function study_community.with_display_name(p_row jsonb, p_scope text) returns jsonb
language sql stable set search_path = '' as $$
  select p_row || pg_catalog.jsonb_build_object(
    'displayName', coalesce(study_community.display_name(x.author_member), 'Study Circle member'),
    'avatarVersion', study_community.avatar_version(x.author_member))
  from (select case when p_scope in ('queue','reports','safeguarding') then
      (select r.author_id from study_community.revisions r where r.id = (p_row->>'revisionId')::uuid)
    else
      (select i.author_id from study_community.items i where i.id = (p_row->>'id')::uuid)
    end as author_member) x
$$;

create or replace function public.study_community_join(p_role text, p_account uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare member jsonb;
begin
  if p_role = 'student' and exists (select 1 from public.students where id = p_account and is_active) then
    insert into study_community.members (role, student_id) values ('student', p_account) on conflict (student_id) do nothing;
  elsif p_role = 'teacher' and exists (select 1 from auth.users where id = p_account and deleted_at is null
    and coalesce(banned_until <= now(), true) and not coalesce(is_anonymous, false)) then
    insert into study_community.members (role, teacher_id) values ('teacher', p_account) on conflict (teacher_id) do nothing;
  else
    return jsonb_build_object('error','forbidden');
  end if;
  member := public.study_community_read(p_role,p_account,'member');
  if member ? 'error' then return member; end if;
  return member || jsonb_build_object(
    'displayName', study_community.display_name((member->>'cacheKey')::uuid),
    'avatarVersion', study_community.avatar_version((member->>'cacheKey')::uuid));
end;
$$;

create function public.study_community_avatar(p_role text, p_account uuid, p_item uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare member study_community.members := study_community.actor(p_role,p_account); author uuid; allowed boolean := false; image bytea;
begin
  if member.id is null then return jsonb_build_object('error','forbidden'); end if;
  if p_item is null then
    author := member.id;
  else
    select i.author_id, (i.author_id = member.id or member.moderator or exists(select 1 from study_community.visible v where v.id = i.id))
      into author, allowed from study_community.items i where i.id = p_item;
    if author is null then
      select r.author_id, (r.author_id = member.id or member.moderator)
        into author, allowed from study_community.revisions r where r.id = p_item;
    end if;
    if author is null or not coalesce(allowed,false) then return jsonb_build_object('error','not_found'); end if;
  end if;
  select a.avatar_png into image from study_community.members m
    join public.student_avatars a on a.student_id = m.student_id
    where m.id = author and m.enabled and m.role = 'student'
      and exists (select 1 from study_community.active_members active where active.id = m.id);
  if image is null then return jsonb_build_object('error','not_found'); end if;
  return jsonb_build_object('data', encode(image,'base64'));
end;
$$;

revoke all on function study_community.avatar_version(uuid), study_community.with_display_name(jsonb,text) from public, anon, authenticated, service_role;
revoke all on function public.study_community_finish(uuid,uuid,text), public.study_community_finish_review(uuid,uuid,text,boolean),
  public.study_community_decide_review(text,uuid,uuid,text), public.study_community_join(text,uuid),
  public.study_community_avatar(text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.study_community_finish_review(uuid,uuid,text,boolean),
  public.study_community_decide_review(text,uuid,uuid,text), public.study_community_join(text,uuid),
  public.study_community_avatar(text,uuid,uuid) to service_role;

commit;
