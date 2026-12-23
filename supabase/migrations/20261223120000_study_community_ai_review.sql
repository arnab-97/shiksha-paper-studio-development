begin;

create table study_community.review_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
alter table study_community.review_settings enable row level security;
revoke all on study_community.review_settings from public, anon, authenticated, service_role;
insert into study_community.review_settings default values;

alter table study_community.drafts add column item_context uuid generated always as
  (nullif(context_id,'00000000-0000-0000-0000-000000000000'::uuid)) stored;
alter table study_community.drafts add foreign key (item_context) references study_community.items(id) on delete cascade not valid;
create index on study_community.drafts (item_context) where item_context is not null;
create index on study_community.items (thread_id) where thread_id is not null;

create function public.study_community_ai_review_settings(p_role text, p_account uuid, p_enabled boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare member study_community.members := study_community.actor(p_role,p_account); current_enabled boolean;
begin
  if member.id is null or member.role <> 'teacher' or not member.moderator then return jsonb_build_object('error','forbidden'); end if;
  if p_enabled is not null then
    update study_community.review_settings set enabled = p_enabled where singleton returning enabled into current_enabled;
  else
    select enabled into strict current_enabled from study_community.review_settings where singleton;
  end if;
  return jsonb_build_object('enabled',current_enabled);
end;
$$;

create or replace function public.study_community_post(p_role text, p_account uuid, p_request uuid, p_target uuid, p_edit uuid, p_title text, p_body text, p_subject text, p_kind text, p_document jsonb, p_image text, p_alt text, p_keep_image boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare member study_community.members := study_community.actor(p_role,p_account); result jsonb; revision uuid; item uuid; current_status text; review_enabled boolean;
begin
  if member.id is null then return jsonb_build_object('error','forbidden'); end if;
  perform pg_advisory_xact_lock(hashtextextended(member.id::text,0));
  select id into revision from study_community.revisions where author_id = member.id and request_id = p_request;
  if found then
    return (select jsonb_build_object('itemId',r.item_id,'revisionId',r.id,'retryAt',m.next_submission_at,'status',r.status)
      from study_community.revisions r join study_community.members m on m.id = r.author_id where r.id = revision);
  end if;
  select enabled into strict review_enabled from study_community.review_settings where singleton;
  result := public.study_community_submit_rich(p_role,p_account,p_request,p_target,p_edit,p_title,p_body,p_subject,p_kind,p_document,p_image,p_alt,p_keep_image);
  if result ? 'error' then return result; end if;
  revision := (result->>'revisionId')::uuid;
  item := (result->>'itemId')::uuid;
  if not review_enabled then
    if not study_community.publish(item,revision,null,'author_published') then
      raise exception using errcode = 'PT409', message = 'Discussion is no longer available';
    end if;
    update study_community.jobs set finished = true, claim_id = null where revision_id = revision;
  end if;
  select status into strict current_status from study_community.revisions where id = revision;
  return result || jsonb_build_object('status',current_status);
end;
$$;

create function public.study_community_decide_review(p_role text, p_account uuid, p_revision uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare member study_community.members := study_community.actor(p_role,p_account); reason_value text;
begin
  if member.id is null or member.role <> 'teacher' or not member.moderator then return jsonb_build_object('error','forbidden'); end if;
  if p_action not in ('approve','decline') or p_action is null then return jsonb_build_object('error','invalid'); end if;
  select case reason when 'privacy_uncertain' then 'privacy' when 'link' then 'privacy' when 'uncertain' then 'clarity' else reason end
    into reason_value from study_community.revisions where id = p_revision and status = 'review';
  return public.study_community_review(p_role,p_account,p_revision,null,p_action,coalesce(reason_value,'clarity'));
end;
$$;

create or replace function study_community.public_item(p_item uuid, p_member uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id',i.id,'depth',i.depth,'title',r.title,'body',r.body,'subject',r.subject,'kind',r.kind,
    'alias',m.alias,'role',m.role,'publishedAt',i.published_at,'own',i.author_id = p_member,
    'likes',case when i.depth = 0 then (select count(*) from study_community.likes where item_id = i.id) else 0 end,
    'liked',exists(select 1 from study_community.likes where item_id = i.id and member_id = p_member),
    'responses',(select count(*) from study_community.visible v where v.parent_id = i.id))
  from study_community.visible i join study_community.revisions r on r.id = i.current_revision
  join study_community.members m on m.id = i.author_id where i.id = p_item
$$;

create function public.study_community_delete_post(p_role text, p_account uuid, p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare member study_community.members := study_community.actor(p_role,p_account); post study_community.items; item_ids uuid[];
begin
  if member.id is null then return jsonb_build_object('error','forbidden'); end if;
  select * into post from study_community.items where id = p_item and depth = 0 for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  if post.author_id <> member.id and (member.role <> 'teacher' or not exists (
    select 1 from study_community.visible where id = p_item
  )) then return jsonb_build_object('error','not_found'); end if;
  select array_agg(id) into item_ids from study_community.items where id = p_item or thread_id = p_item;
  delete from study_community.receipts where notice_id in (select id from study_community.notices where item_id = any(item_ids));
  delete from study_community.notices where item_id = any(item_ids);
  delete from study_community.likes where item_id = any(item_ids);
  delete from study_community.reports where item_id = any(item_ids);
  delete from study_community.audit where item_id = any(item_ids);
  delete from study_community.revisions where item_id = any(item_ids);
  delete from study_community.items where id = any(item_ids);
  return jsonb_build_object('ok',true);
end;
$$;

create or replace function public.study_community_screen_payload(p_revision uuid, p_claim uuid, p_include_image boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('alt',x.alt,'image',case when p_include_image and x.alt is not null then encode(x.image,'base64') end)
  from study_community.jobs j join study_community.revisions r on r.id = j.revision_id
  join study_community.items i on i.current_revision = r.id and i.id = r.item_id
  join study_community.active_members m on m.id = r.author_id
  left join study_community.presentation x on x.revision_id = r.id
  where j.revision_id = p_revision and j.claim_id = p_claim and not j.finished and r.status = 'checking'
    and i.removed_at is null and (i.parent_id is null or exists(select 1 from study_community.visible v where v.id = i.parent_id))
$$;

create function public.study_community_finish_review(p_revision uuid, p_claim uuid, p_verdict text, p_local boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare root_id uuid; applied text;
begin
  select coalesce(i.thread_id,i.id) into root_id from study_community.revisions r join study_community.items i on i.id = r.item_id where r.id = p_revision;
  if not found then return 'done'; end if;
  perform 1 from study_community.items where id = root_id for update;
  if p_claim is null or not exists (select 1 from study_community.jobs where revision_id = p_revision and claim_id = p_claim and not finished) then return 'done'; end if;
  applied := public.study_community_finish(p_revision,p_claim,p_verdict);
  if applied = 'done' then
    if p_verdict = 'failure' then
      update study_community.revisions set status = 'changes' where id = p_revision and status = 'review' and reason = 'ai_unavailable';
    elsif not p_local and p_verdict in ('privacy','link') then
      update study_community.revisions set status = 'review' where id = p_revision and status = 'changes' and reason = p_verdict;
    end if;
  end if;
  return applied;
end;
$$;

revoke all on function public.study_community_ai_review_settings(text,uuid,boolean), public.study_community_decide_review(text,uuid,uuid,text), public.study_community_delete_post(text,uuid,uuid), public.study_community_finish_review(uuid,uuid,text,boolean) from public, anon, authenticated;
grant execute on function public.study_community_ai_review_settings(text,uuid,boolean), public.study_community_decide_review(text,uuid,uuid,text), public.study_community_delete_post(text,uuid,uuid), public.study_community_finish_review(uuid,uuid,text,boolean), public.study_community_claim(uuid), public.study_community_reserve_dispatch(uuid), public.study_community_screen_payload(uuid,uuid,boolean) to service_role;

commit;
