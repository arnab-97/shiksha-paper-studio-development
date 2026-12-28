begin;
create function public.study_community_activity(p_role text, p_account uuid, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m study_community.members := study_community.actor(p_role,p_account); entries jsonb;
begin
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  if p_offset is null or p_offset not between 0 and 50000 then return jsonb_build_object('error','invalid'); end if;
  select coalesce(jsonb_agg(case when p_role = 'student' then study_community.with_roster_profile(d.row_data,p_account) else d.row_data end order by x."createdAt" desc,x.id desc),'[]'::jsonb) into entries
  from (select i.id,r.title,r.body,r.subject,r.kind,r.status,r.reason,r.created_at as "createdAt",i.depth,
      case when v.id is not null then coalesce(v.thread_id,v.id) end as "threadId",
      i.published_at is null and r.status in ('review','changes') and (i.parent_id is null or parent.id is not null) as editable
    from study_community.items i join study_community.revisions r on r.id = i.current_revision
    left join study_community.items root on root.id = i.thread_id
    left join study_community.visible v on v.id = i.id left join study_community.visible parent on parent.id = i.parent_id
    where i.author_id = m.id and i.removed_at is null and root.removed_at is null and r.status <> 'removed'
    order by r.created_at desc,i.id desc limit 21 offset p_offset) x
  cross join lateral (select study_community.with_display_name(study_community.decorate(to_jsonb(x)),'mine') as row_data) d;
  return jsonb_build_object('rows',entries,'retryAt',m.next_submission_at);
end;
$$;
revoke all on function public.study_community_activity(text,uuid,integer) from public, anon, authenticated;
grant execute on function public.study_community_activity(text,uuid,integer) to service_role;

create or replace function public.study_community_delete_post(p_role text, p_account uuid, p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare member study_community.members; post study_community.items; item_ids uuid[];
begin
  if (study_community.actor(p_role,p_account)).id is null then return jsonb_build_object('error','forbidden'); end if;
  select * into post from study_community.items where id = p_item and depth = 0 for update;
  if not found then return jsonb_build_object('error','not_found'); end if;
  member := study_community.actor(p_role,p_account);
  if member.id is null then return jsonb_build_object('error','forbidden'); end if;
  if post.author_id <> member.id and (member.role <> 'teacher' or not member.moderator or not exists (
    select 1 from study_community.visible where id = post.id
  )) then return jsonb_build_object('error','not_found'); end if;

  select array_agg(id) into item_ids from study_community.items where id = post.id or thread_id = post.id;
  if post.author_id = member.id and not exists (select 1 from study_community.reports where item_id = any(item_ids)) then
    delete from study_community.receipts where notice_id in (select id from study_community.notices where item_id = any(item_ids));
    delete from study_community.notices where item_id = any(item_ids);
    delete from study_community.likes where item_id = any(item_ids);
    delete from study_community.drafts where item_context = any(item_ids);
    delete from study_community.audit where item_id = any(item_ids);
    delete from study_community.revisions where item_id = any(item_ids);
    delete from study_community.items where id = any(item_ids);
    return jsonb_build_object('ok',true);
  end if;

  if post.removed_at is not null then return jsonb_build_object('ok',true); end if;
  update study_community.items set removed_at = clock_timestamp() where id = post.id;
  update study_community.revisions r set status = 'removed', reason = 'removed', decided_at = clock_timestamp()
    from study_community.items i where r.id = i.current_revision and i.id = any(item_ids) and r.status <> 'removed';
  update study_community.jobs j set finished = true, claim_id = null
    from study_community.revisions r where j.revision_id = r.id and r.item_id = any(item_ids) and not j.finished;
  delete from study_community.drafts where item_context = any(item_ids);
  perform study_community.record(post.id,post.current_revision,member.id,'removed',
    case when post.author_id = member.id then 'author_withdrawal' else 'moderator_removal' end);
  return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.study_community_delete_post(text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.study_community_delete_post(text,uuid,uuid) to service_role;
commit;
