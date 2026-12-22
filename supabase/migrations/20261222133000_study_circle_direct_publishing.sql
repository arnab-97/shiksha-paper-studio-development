begin;

alter table study_community.members add column next_idea_at timestamptz;

create or replace function study_community.actor(p_role text, p_account uuid) returns study_community.members
language sql stable set search_path = '' as $$
  select m.* from study_community.members m join study_community.active_members active on active.id = m.id
  where m.role = p_role and case when p_role = 'student' then m.student_id else m.teacher_id end = p_account
$$;

insert into study_community.members (role, student_id)
select 'student', id from public.students where is_active
on conflict (student_id) do nothing;

insert into study_community.members (role, teacher_id)
select 'teacher', id from auth.users
where deleted_at is null and coalesce(banned_until <= now(), true) and not coalesce(is_anonymous, false)
on conflict (teacher_id) do nothing;

create function public.study_community_join(p_role text, p_account uuid) returns jsonb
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

update study_community.revisions set status = 'changes', reason = 'legacy_unpublished', decided_at = clock_timestamp()
where status in ('checking','review');
update study_community.jobs set finished = true, claim_id = null where not finished;

create function public.study_community_post(p_role text, p_account uuid, p_request uuid, p_target uuid, p_edit uuid, p_title text, p_body text, p_subject text, p_kind text, p_document jsonb, p_image text, p_alt text, p_keep_image boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; revision uuid; item uuid; current_status text;
begin
  result := public.study_community_submit_rich(p_role,p_account,p_request,p_target,p_edit,p_title,p_body,p_subject,p_kind,p_document,p_image,p_alt,p_keep_image);
  if result ? 'error' then return result; end if;
  revision := (result->>'revisionId')::uuid;
  item := (result->>'itemId')::uuid;
  select status into current_status from study_community.revisions where id = revision;
  if current_status = 'published' and exists (select 1 from study_community.visible where id = item and current_revision = revision) then return result; end if;
  if current_status <> 'checking' then return jsonb_build_object('error','stale'); end if;
  if not study_community.publish(item,revision,null,'author_published') then
    raise exception using errcode = 'PT409', message = 'Discussion is no longer available';
  end if;
  update study_community.jobs set finished = true, claim_id = null where revision_id = revision;
  return result;
end;
$$;

create function public.study_community_handle_report(p_role text, p_account uuid, p_revision uuid, p_report uuid, p_action text) returns jsonb
language sql security definer set search_path = '' as $$
  select case when p_report is not null and p_action in ('remove','dismiss','escalate','acknowledge')
    then public.study_community_review(p_role,p_account,p_revision,p_report,p_action,null)
    else jsonb_build_object('error','invalid') end
$$;

create function public.study_community_reserve_idea(p_role text, p_account uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m study_community.members := study_community.actor(p_role,p_account); retry_at timestamptz;
begin
  if m.id is null or m.role <> 'teacher' then return jsonb_build_object('error','forbidden'); end if;
  update study_community.members set next_idea_at = clock_timestamp() + interval '30 seconds'
    where id = m.id and (next_idea_at is null or next_idea_at <= clock_timestamp());
  if found then return jsonb_build_object('ok',true); end if;
  select next_idea_at into retry_at from study_community.members where id = m.id;
  return jsonb_build_object('error','cooldown','retryAt',retry_at);
end;
$$;

revoke all on function public.study_community_join(text,uuid), public.study_community_post(text,uuid,uuid,uuid,uuid,text,text,text,text,jsonb,text,text,boolean), public.study_community_handle_report(text,uuid,uuid,uuid,text), public.study_community_reserve_idea(text,uuid) from public, anon, authenticated;
grant execute on function public.study_community_join(text,uuid), public.study_community_post(text,uuid,uuid,uuid,uuid,text,text,text,text,jsonb,text,text,boolean), public.study_community_handle_report(text,uuid,uuid,uuid,text), public.study_community_reserve_idea(text,uuid) to service_role;
revoke execute on function public.study_community_submit(text,uuid,uuid,uuid,uuid,text,text,text,text), public.study_community_submit_rich(text,uuid,uuid,uuid,uuid,text,text,text,text,jsonb,text,text,boolean), public.study_community_review(text,uuid,uuid,uuid,text,text), public.study_community_claim(uuid), public.study_community_finish(uuid,uuid,text), public.study_community_reserve_dispatch(uuid), public.study_community_screen_payload(uuid,uuid,boolean) from service_role;

commit;
