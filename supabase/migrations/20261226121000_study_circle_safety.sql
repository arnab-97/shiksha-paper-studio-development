begin;

create or replace function study_community.with_display_name(p_row jsonb, p_scope text) returns jsonb
language sql stable set search_path = '' as $$
  select (p_row - 'displayName' - 'avatarVersion') || jsonb_build_object('alias', coalesce(p_row->>'alias', (
    select m.alias from study_community.members m where m.id = case
      when p_scope in ('queue','reports','safeguarding') then
        (select r.author_id from study_community.revisions r where r.id = (p_row->>'revisionId')::uuid)
      else (select i.author_id from study_community.items i where i.id = (p_row->>'id')::uuid)
    end
  )))
$$;

create or replace function public.study_community_join(p_role text, p_account uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_role = 'student' and exists (select 1 from public.students where id = p_account and is_active) then
    insert into study_community.members (role, student_id) values ('student', p_account) on conflict (student_id) do nothing;
  elsif p_role = 'teacher' and exists (select 1 from auth.users where id = p_account and deleted_at is null
    and coalesce(banned_until <= now(), true) and not coalesce(is_anonymous, false)) then
    insert into study_community.members (role, teacher_id) values ('teacher', p_account) on conflict (teacher_id) do nothing;
  else
    return jsonb_build_object('error','forbidden');
  end if;
  return public.study_community_read(p_role,p_account,'member');
end;
$$;

-- Remove the identity lookup itself, not just the link to it.
drop function public.study_community_avatar(text,uuid,uuid);
drop function study_community.avatar_version(uuid);
drop function study_community.display_name(uuid);

create or replace function public.study_community_delete_post(p_role text, p_account uuid, p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare member study_community.members; post study_community.items;
begin
  if (study_community.actor(p_role,p_account)).id is null then return jsonb_build_object('error','forbidden'); end if;
  select * into post from study_community.items where id = p_item and depth = 0 for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  member := study_community.actor(p_role,p_account);
  if member.id is null then return jsonb_build_object('error','forbidden'); end if;
  if post.author_id <> member.id and (member.role <> 'teacher' or not member.moderator or not exists (
    select 1 from study_community.visible where id = post.id
  )) then return jsonb_build_object('error','not_found'); end if;
  if post.removed_at is not null then return jsonb_build_object('ok',true); end if;

  -- All moderation and reply operations serialize on the root. Keep reports and audit rows even for author withdrawal.
  update study_community.items set removed_at = clock_timestamp() where id = post.id;
  update study_community.revisions r set status = 'removed', reason = 'removed', decided_at = clock_timestamp()
    from study_community.items i where r.id = i.current_revision and (i.id = post.id or i.thread_id = post.id) and r.status <> 'removed';
  update study_community.jobs j set finished = true, claim_id = null
    from study_community.revisions r join study_community.items i on i.id = r.item_id
    where j.revision_id = r.id and (i.id = post.id or i.thread_id = post.id) and not j.finished;
  delete from study_community.drafts d using study_community.items i
    where d.item_context = i.id and (i.id = post.id or i.thread_id = post.id);
  perform study_community.record(post.id,post.current_revision,member.id,'removed',
    case when post.author_id = member.id then 'author_withdrawal' else 'moderator_removal' end);
  return jsonb_build_object('ok',true);
end;
$$;

create or replace function public.study_community_post(p_role text, p_account uuid, p_request uuid, p_target uuid, p_edit uuid, p_title text, p_body text, p_subject text, p_kind text, p_document jsonb, p_image text, p_alt text, p_keep_image boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; current_status text;
begin
  result := public.study_community_submit_rich(p_role,p_account,p_request,p_target,p_edit,p_title,p_body,p_subject,p_kind,p_document,p_image,p_alt,p_keep_image);
  if result ? 'error' then return result; end if;
  select status into strict current_status from study_community.revisions where id = (result->>'revisionId')::uuid;
  return result || jsonb_build_object('status',current_status);
end;
$$;

create or replace function public.study_community_screen_payload(p_revision uuid, p_claim uuid, p_include_image boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('aiEnabled', coalesce(settings.enabled,false), 'alt',x.alt,
    'image',case when p_include_image and settings.enabled and x.alt is not null then encode(x.image,'base64') end)
  from study_community.jobs j join study_community.revisions r on r.id = j.revision_id
  join study_community.items i on i.current_revision = r.id and i.id = r.item_id
  join study_community.active_members m on m.id = r.author_id
  left join study_community.presentation x on x.revision_id = r.id
  left join study_community.review_settings settings on settings.singleton
  where j.revision_id = p_revision and j.claim_id = p_claim and not j.finished and r.status = 'checking'
    and i.removed_at is null and (i.parent_id is null or exists(select 1 from study_community.visible v where v.id = i.parent_id))
$$;

create or replace function public.study_community_finish_review(p_revision uuid, p_claim uuid, p_verdict text, p_local boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare root_id uuid; ai_enabled boolean; applied text; effective_verdict text := p_verdict;
begin
  select coalesce(i.thread_id,i.id) into root_id from study_community.revisions r join study_community.items i on i.id = r.item_id where r.id = p_revision;
  if not found then return 'done'; end if;
  perform 1 from study_community.items where id = root_id for update;
  if p_claim is null or not exists (select 1 from study_community.jobs where revision_id = p_revision and claim_id = p_claim and not finished) then return 'done'; end if;
  select enabled into ai_enabled from study_community.review_settings where singleton for share;
  if not coalesce(ai_enabled,false) and p_verdict in ('pass','approve','failure') then effective_verdict := 'manual_only'; end if;
  applied := public.study_community_finish(p_revision,p_claim,effective_verdict);
  if applied = 'done' then
    if effective_verdict = 'manual_only' and not coalesce(ai_enabled,false) then
      update study_community.revisions set reason = 'manual_review' where id = p_revision and status = 'review' and reason = 'ai_unavailable';
    elsif p_local and effective_verdict in ('privacy','link') then
      update study_community.revisions set status = 'changes' where id = p_revision and status = 'review' and reason = effective_verdict;
    end if;
  end if;
  return applied;
end;
$$;

-- Prior direct publications have no screening decision. Withdraw them without losing their history.
with unreviewed as (
  update study_community.revisions r set status = 'changes', reason = 'legacy_unpublished', decided_at = clock_timestamp()
  from study_community.items i where i.current_revision = r.id and i.removed_at is null and r.status = 'published'
    and exists (select 1 from study_community.audit a where a.revision_id = r.id and a.decision = 'published' and a.reason = 'author_published')
  returning r.item_id,r.id
), hidden as (
  update study_community.items i set published_at = null from unreviewed u where i.id = u.item_id
)
insert into study_community.audit(item_id, revision_id, decision, reason)
select item_id,id,'not_published','legacy_unpublished' from unreviewed;

commit;
