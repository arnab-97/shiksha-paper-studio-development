begin;

create function study_community.teacher_display_name(p_member uuid) returns text
language sql stable set search_path = '' as $$
  select candidate.name
  from study_community.active_members m
  join auth.users u on u.id = m.teacher_id
  cross join lateral (values
    (1, btrim(u.raw_user_meta_data->>'study_circle_display_name')),
    (2, btrim(u.raw_user_meta_data->>'full_name')),
    (3, btrim(u.raw_user_meta_data->>'display_name')),
    (4, btrim(u.raw_user_meta_data->>'name'))
  ) as candidate(priority, name)
  where m.id = p_member and m.role = 'teacher' and not coalesce(u.is_anonymous, false)
    and char_length(candidate.name) between 1 and 120
    and candidate.name !~* '[0-9@[:cntrl:]]|https?://'
    and lower(candidate.name) <> lower(split_part(coalesce(u.email, ''), '@', 1))
  order by candidate.priority limit 1
$$;

revoke all on function study_community.teacher_display_name(uuid) from public, anon, authenticated, service_role;

create or replace function study_community.with_display_name(p_row jsonb, p_scope text) returns jsonb
language sql stable set search_path = '' as $$
  select (p_row - 'displayName' - 'avatarVersion') || jsonb_build_object(
    'alias', coalesce(p_row->>'alias', m.alias),
    'displayName', case when m.role = 'teacher' then coalesce(study_community.teacher_display_name(m.id), 'Teacher') end
  )
  from (select case
    when p_scope in ('queue','reports','safeguarding') then
      (select r.author_id from study_community.revisions r where r.id = (p_row->>'revisionId')::uuid)
    else (select i.author_id from study_community.items i where i.id = (p_row->>'id')::uuid)
  end as author_id) as author
  left join study_community.members m on m.id = author.author_id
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
  if p_role = 'teacher' and not member ? 'error' then
    return member || jsonb_build_object('displayName',study_community.teacher_display_name((member->>'cacheKey')::uuid));
  end if;
  return member;
end;
$$;

commit;
