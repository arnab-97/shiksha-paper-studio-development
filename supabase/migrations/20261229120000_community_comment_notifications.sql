begin;

create or replace function study_community.notify_published_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare notified_members uuid[];
begin
  if old.published_at is null and new.published_at is not null and new.depth > 0 and new.removed_at is null then
    select coalesce(array_agg(distinct recipient.id), array[]::uuid[]) into notified_members
      from study_community.active_members recipient
      where recipient.id <> new.author_id
        and recipient.id in (
          select parent.author_id from study_community.items parent where parent.id = new.parent_id
          union
          select thread.author_id from study_community.items thread where thread.id = new.thread_id
        );

    insert into study_community.notices(item_id, audience, created_at)
      values (new.id, notified_members, new.published_at)
      on conflict (item_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function study_community.notify_published_reply() from public, anon, authenticated, service_role;
create trigger study_community_reply_notice_after_publish
  after update of published_at on study_community.items
  for each row
  when (old.published_at is null and new.published_at is not null and new.depth > 0)
  execute function study_community.notify_published_reply();

create function public.study_community_notification_feed(p_role text, p_account uuid, p_unread_only boolean, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare member study_community.members := study_community.actor(p_role, p_account); result jsonb;
begin
  if member.id is null then return jsonb_build_object('error', 'forbidden'); end if;
  if p_offset is null or p_offset < 0 or p_offset > 50000 then return jsonb_build_object('error', 'invalid'); end if;

  with inbox as (
    select n.id, coalesce(item.thread_id, item.id) as thread_id, n.created_at, receipt.read_at,
      case item.depth when 0 then 'community' when 1 then 'comment' else 'reply' end as kind,
      case item.depth when 0 then 'New Study Circle discussion' when 1 then 'New comment in Study Circle' else 'New reply in Study Circle' end as title
    from study_community.notices n
    join study_community.visible item on item.id = n.item_id
    left join study_community.receipts receipt on receipt.notice_id = n.id and receipt.member_id = member.id
    where member.id = any(n.audience)
  )
  select jsonb_build_object(
    'unread', (select count(*) from inbox where read_at is null),
    'rows', case when coalesce(p_unread_only, false) then '[]'::jsonb else (
      select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb)
      from (select * from inbox order by created_at desc, id desc limit 51 offset p_offset) page
    ) end
  ) into result;

  return result;
end;
$$;

create function public.study_community_push_targets(p_revision uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'notificationId', notice.id,
    'threadId', coalesce(item.thread_id, item.id),
    'subscriptionId', subscription.id,
    'studentId', subscription.student_id,
    'endpoint', subscription.endpoint,
    'p256dh', subscription.p256dh,
    'auth', subscription.auth_key,
    'depth', item.depth
  ) order by subscription.id), '[]'::jsonb)
  from study_community.notices notice
  join study_community.visible item on item.id = notice.item_id
  join study_community.revisions revision on revision.id = item.current_revision and revision.id = p_revision
  join study_community.active_members member on member.id = any(notice.audience) and member.role = 'student'
  join public.students student on student.id = member.student_id and student.is_active
  join public.student_push_subscriptions subscription on subscription.student_id = student.id and subscription.created_at <= notice.created_at
$$;

revoke all on function public.study_community_notification_feed(text, uuid, boolean, integer), public.study_community_push_targets(uuid) from public, anon, authenticated;
grant execute on function public.study_community_notification_feed(text, uuid, boolean, integer), public.study_community_push_targets(uuid) to service_role;

commit;
