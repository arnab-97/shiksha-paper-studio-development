begin;

create function study_community.public_item(p_item uuid, p_member uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id',i.id,'depth',i.depth,'title',r.title,'body',r.body,'subject',r.subject,'kind',r.kind,
    'alias',m.alias,'role',m.role,'publishedAt',i.published_at,
    'likes',case when i.depth = 0 then (select count(*) from study_community.likes where item_id = i.id) else 0 end,
    'liked',exists(select 1 from study_community.likes where item_id = i.id and member_id = p_member),
    'responses',(select count(*) from study_community.visible v where v.parent_id = i.id))
  from study_community.visible i join study_community.revisions r on r.id = i.current_revision
  join study_community.members m on m.id = i.author_id where i.id = p_item
$$;

create function public.study_community_read(p_role text, p_account uuid, p_scope text, p_target uuid default null, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m study_community.members := study_community.actor(p_role,p_account); records jsonb; target jsonb;
begin
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  if p_offset is null or p_offset < 0 or p_offset > 50000 then return jsonb_build_object('error','invalid'); end if;
  if p_scope = 'member' then
    return jsonb_build_object('cacheKey',m.id,'role',m.role,'alias',m.alias,'moderator',m.moderator,'safeguarding',m.safeguarding,'retryAt',m.next_submission_at);
  elsif p_scope in ('feed','thread','replies') then
    if p_scope <> 'feed' then
      select study_community.public_item(id,m.id) into target from study_community.visible
        where id = p_target and depth = case when p_scope = 'thread' then 0 else 1 end;
      if not found then return jsonb_build_object('error','not_found'); end if;
    end if;
    if p_scope = 'feed' then
      select coalesce(jsonb_agg(study_community.public_item(x.id,m.id) order by x.published_at desc,x.id desc),'[]'::jsonb) into records
        from (select id,published_at from study_community.visible where depth = 0 order by published_at desc,id desc limit 21 offset p_offset) x;
    else
      select coalesce(jsonb_agg(study_community.public_item(x.id,m.id) order by x.published_at,x.id),'[]'::jsonb) into records
        from (select id,published_at from study_community.visible where parent_id = p_target order by published_at,id limit 21 offset p_offset) x;
    end if;
    return jsonb_build_object('rows',records,'target',target,'retryAt',m.next_submission_at);
  elsif p_scope = 'mine' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x."createdAt" desc,x.id desc),'[]'::jsonb) into records
    from (select i.id,r.title,r.body,r.subject,r.kind,r.status,r.reason,r.created_at as "createdAt",i.depth,
      case when v.id is not null then coalesce(v.thread_id,v.id) end as "threadId",
      i.published_at is null and i.removed_at is null and r.status in ('review','changes') and (i.parent_id is null or parent.id is not null) as editable
      from study_community.items i join study_community.revisions r on r.id = i.current_revision
      left join study_community.visible v on v.id = i.id left join study_community.visible parent on parent.id = i.parent_id
      where i.author_id = m.id order by r.created_at desc,i.id desc limit 21 offset p_offset) x;
    return jsonb_build_object('rows',records,'retryAt',m.next_submission_at);
  elsif p_scope = 'queue' then
    if not m.moderator then return jsonb_build_object('error','forbidden'); end if;
    select coalesce(jsonb_agg(to_jsonb(x) order by x."createdAt",x."revisionId"),'[]'::jsonb) into records
      from (select r.id as "revisionId",r.title,r.body,r.reason,r.created_at as "createdAt",r.subject,r.kind,i.depth,
        i.author_id = m.id as own, parent.body as "parentBody"
        from study_community.revisions r join study_community.items i on i.current_revision = r.id
        left join study_community.visible p on p.id = i.parent_id left join study_community.revisions parent on parent.id = p.current_revision
        where r.status = 'review' and i.removed_at is null order by r.created_at,r.id limit 21 offset p_offset) x;
    return jsonb_build_object('rows',records);
  elsif p_scope in ('reports','safeguarding') then
    if (p_scope = 'reports' and not m.moderator) or (p_scope = 'safeguarding' and not m.safeguarding) then return jsonb_build_object('error','forbidden'); end if;
    select coalesce(jsonb_agg(to_jsonb(x) order by x."createdAt",x.id),'[]'::jsonb) into records
      from (select a.id,r.id as "revisionId",r.title,r.body,a.reason,a.created_at as "createdAt",i.author_id = m.id as own
        from study_community.reports a join study_community.items i on i.id = a.item_id
        join study_community.revisions r on r.id = a.revision_id
        where a.status = case when p_scope = 'reports' then 'open' else 'escalated' end
          and (p_scope = 'safeguarding' or not exists(select 1 from study_community.reports e where e.revision_id = r.id and e.status in ('escalated','acknowledged')))
        order by a.created_at,a.id limit 21 offset p_offset) x;
    return jsonb_build_object('rows',records);
  elsif p_scope in ('notices','unread') then
    with inbox as (
      select n.id,n.item_id as thread_id,n.created_at,r.read_at
        from study_community.notices n join study_community.visible i on i.id = n.item_id
        left join study_community.receipts r on r.notice_id = n.id and r.member_id = m.id
        where m.id = any(n.audience)
    )
    select jsonb_build_object('unread',(select count(*) from inbox where read_at is null),
      'rows',case when p_scope = 'notices' then (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc,n.id desc),'[]'::jsonb)
        from (select *, 'community'::text as kind,'New study community post'::text as title from inbox order by created_at desc,id desc limit 51 offset p_offset) n) else '[]'::jsonb end)
      into records;
    return records;
  end if;
  return jsonb_build_object('error','invalid');
end;
$$;

create function public.study_community_receipt(p_role text, p_account uuid, p_notice uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m study_community.members := study_community.actor(p_role,p_account);
begin
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  if not exists(select 1 from study_community.notices n join study_community.visible i on i.id = n.item_id where n.id = p_notice and m.id = any(n.audience)) then
    return jsonb_build_object('error','not_found');
  end if;
  insert into study_community.receipts(notice_id,member_id) values(p_notice,m.id) on conflict do nothing;
  return jsonb_build_object('ok',true);
end;
$$;

create function public.study_community_draft(p_role text, p_account uuid, p_context uuid, p_payload jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m study_community.members := study_community.actor(p_role,p_account); context_key uuid := coalesce(p_context,'00000000-0000-0000-0000-000000000000');
begin
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  if p_payload is null then
    return jsonb_build_object('draft',(select payload from study_community.drafts where member_id = m.id and context_id = context_key and updated_at > now() - interval '1 day'));
  end if;
  if p_context is not null and not exists(select 1 from study_community.visible where id = p_context and depth < 2)
    and not exists(select 1 from study_community.items where id = p_context and author_id = m.id and published_at is null and removed_at is null) then
    return jsonb_build_object('error','not_found');
  end if;
  if jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 16000 then return jsonb_build_object('error','invalid'); end if;
  perform pg_advisory_xact_lock(hashtextextended(m.id::text,0));
  insert into study_community.drafts(member_id,context_id,payload) values (m.id,context_key,p_payload)
    on conflict (member_id,context_id) do update set payload = excluded.payload,updated_at = clock_timestamp();
  delete from study_community.drafts where member_id = m.id and context_id in (
    select context_id from study_community.drafts where member_id = m.id order by updated_at desc,context_id offset 20
  );
  return jsonb_build_object('ok',true);
end;
$$;

create function public.study_community_claim(p_revision uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j study_community.jobs; i study_community.items; r study_community.revisions; lease uuid := gen_random_uuid();
begin
  select * into r from study_community.revisions where id = p_revision;
  select * into i from study_community.items where id = r.item_id;
  if not found then return null; end if;
  perform 1 from study_community.items where id = coalesce(i.thread_id,i.id) for update;
  select * into i from study_community.items where id = r.item_id;
  select * into r from study_community.revisions where id = p_revision;
  select * into j from study_community.jobs where revision_id = p_revision for update;
  if not found or j.finished or j.available_at > clock_timestamp() then return null; end if;
  if i.current_revision <> p_revision or i.removed_at is not null or r.status <> 'checking' then
    update study_community.jobs set finished = true,claim_id = null where revision_id = p_revision;
    return null;
  end if;
  if not exists (select 1 from study_community.active_members where id = i.author_id)
    or (i.parent_id is not null and not exists (select 1 from study_community.visible where id = i.parent_id)) then
    update study_community.revisions set status = 'changes', reason = 'unavailable', decided_at = clock_timestamp() where id = p_revision;
    update study_community.jobs set finished = true,claim_id = null where revision_id = p_revision;
    perform study_community.record(i.id,p_revision,null,'not_published','unavailable');
    return null;
  end if;
  update study_community.jobs set claim_id = lease, available_at = clock_timestamp() + interval '90 seconds', attempts = attempts + 1 where revision_id = p_revision;
  return jsonb_build_object('claimId',lease,'title',r.title,'body',r.body,'attempt',j.attempts + 1);
end;
$$;

create function public.study_community_finish(p_revision uuid, p_claim uuid, p_verdict text) returns text
language plpgsql security definer set search_path = '' as $$
declare j study_community.jobs; i study_community.items; r study_community.revisions; status_value text; reason_value text := p_verdict;
begin
  if p_verdict is null or p_verdict not in ('pass','privacy','link','privacy_uncertain','bullying','unsafe','off_topic','uncertain','failure','manual_only') then return 'invalid'; end if;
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
  if p_verdict = 'pass' then
    if not study_community.publish(i.id,r.id,null,'ai_pass') then status_value := 'changes'; reason_value := 'unavailable'; end if;
  elsif p_verdict in ('privacy','link') then status_value := 'changes';
  else
    status_value := 'review';
    if p_verdict in ('failure','manual_only') then reason_value := 'ai_unavailable'; end if;
  end if;
  if status_value is not null then
    update study_community.revisions set status = status_value,reason = reason_value,decided_at = clock_timestamp() where id = p_revision;
    perform study_community.record(i.id,r.id,null,status_value,reason_value);
  end if;
  update study_community.jobs set finished = true,claim_id = null where revision_id = p_revision;
  return 'done';
end;
$$;

create function public.study_community_reserve_dispatch(p_revision uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update study_community.jobs set dispatch_after = clock_timestamp() + interval '90 seconds'
    where revision_id = p_revision and not finished and available_at <= clock_timestamp() and dispatch_after <= clock_timestamp();
  return found;
end;
$$;

revoke all on function public.study_community_reserve_dispatch(uuid) from public, anon, authenticated;
grant execute on function public.study_community_reserve_dispatch(uuid) to service_role;

create function public.study_community_maintenance() returns uuid[]
language plpgsql security definer set search_path = '' as $$
begin
  delete from study_community.drafts where updated_at < now() - interval '1 day';
  update study_community.revisions set title = null,body = null where body is not null and status in ('changes','superseded','removed') and decided_at < now() - interval '14 days';
  update study_community.revisions set title = null,body = null,status = 'changes',reason = 'review_expired',decided_at = clock_timestamp()
    where status = 'review' and decided_at < now() - interval '14 days';
  return array(select revision_id from study_community.jobs where not finished and available_at <= clock_timestamp() and dispatch_after <= clock_timestamp() order by available_at,revision_id limit 50);
end;
$$;

revoke all on function public.study_community_read(text,uuid,text,uuid,integer), public.study_community_receipt(text,uuid,uuid), public.study_community_draft(text,uuid,uuid,jsonb), public.study_community_claim(uuid), public.study_community_finish(uuid,uuid,text), public.study_community_maintenance() from public, anon, authenticated;
grant execute on function public.study_community_read(text,uuid,text,uuid,integer), public.study_community_receipt(text,uuid,uuid), public.study_community_draft(text,uuid,uuid,jsonb), public.study_community_claim(uuid), public.study_community_finish(uuid,uuid,text), public.study_community_maintenance() to service_role;
commit;
