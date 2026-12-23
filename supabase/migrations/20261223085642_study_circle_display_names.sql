begin;

create function study_community.display_name(p_member uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce((
    select name from (values
      (1, pg_catalog.btrim(s.full_name)),
      (2, pg_catalog.btrim(t.raw_user_meta_data->>'full_name')),
      (3, pg_catalog.btrim(t.raw_user_meta_data->>'display_name')),
      (4, pg_catalog.btrim(t.raw_user_meta_data->>'name')),
      (5, pg_catalog.btrim(t.raw_user_meta_data->>'username')),
      (6, pg_catalog.btrim(t.raw_user_meta_data->>'preferred_username')),
      (7, pg_catalog.btrim(pg_catalog.split_part(coalesce(s.email, t.email), '@', 1)))
    ) as candidates(priority,name)
    where pg_catalog.char_length(name) between 1 and 120
      and name !~* '[@[:cntrl:]]|https?://|([0-9][ .()+-]*){10,}'
    order by priority limit 1
  ), case when m.role = 'student' then 'Student' else 'Teacher' end)
  from study_community.members m
  left join public.students s on s.id = m.student_id and s.is_active
  left join auth.users t on t.id = m.teacher_id and t.deleted_at is null
    and coalesce(t.banned_until <= now(), true) and not coalesce(t.is_anonymous, false)
  where m.id = p_member
$$;

create function study_community.with_display_name(p_row jsonb, p_scope text) returns jsonb
language sql stable set search_path = '' as $$
  select p_row || pg_catalog.jsonb_build_object('displayName', coalesce(study_community.display_name(
    case when p_scope in ('queue','reports','safeguarding') then
      (select r.author_id from study_community.revisions r where r.id = (p_row->>'revisionId')::uuid)
    else
      (select i.author_id from study_community.items i where i.id = (p_row->>'id')::uuid)
    end
  ), 'Study Circle member'))
$$;

revoke all on function study_community.display_name(uuid), study_community.with_display_name(jsonb,text) from public, anon, authenticated, service_role;

create or replace function public.study_community_read_rich(p_role text, p_account uuid, p_scope text, p_target uuid, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb := public.study_community_read(p_role,p_account,p_scope,p_target,p_offset); rows_rich jsonb;
begin
  if result ? 'rows' and p_scope in ('feed','thread','replies','mine','queue','reports','safeguarding') then
    select coalesce(jsonb_agg(study_community.with_display_name(study_community.decorate(row),p_scope) order by n),'[]'::jsonb) into rows_rich
      from jsonb_array_elements(result->'rows') with ordinality as x(row,n);
    result := jsonb_set(result,'{rows}',rows_rich);
    if jsonb_typeof(result->'target') = 'object' then
      result := jsonb_set(result,'{target}',study_community.with_display_name(study_community.decorate(result->'target'),p_scope));
    end if;
  end if;
  return result;
end;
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
  return member || jsonb_build_object('displayName',study_community.display_name((member->>'cacheKey')::uuid));
end;
$$;

commit;
