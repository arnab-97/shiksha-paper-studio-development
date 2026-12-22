begin;

create table study_community.presentation (
  revision_id uuid primary key references study_community.revisions(id) on delete cascade,
  document jsonb check (octet_length(document::text) <= 12000),
  image bytea check (octet_length(image) between 1 and 750000),
  alt text check (char_length(btrim(alt)) between 1 and 160),
  check ((image is null) = (alt is null))
);
alter table study_community.presentation enable row level security;
revoke all on study_community.presentation from public, anon, authenticated, service_role;

create function public.study_community_submit_rich(p_role text, p_account uuid, p_request uuid, p_target uuid, p_edit uuid, p_title text, p_body text, p_subject text, p_kind text, p_document jsonb, p_image text, p_alt text, p_keep_image boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m study_community.members; old_revision uuid; revision uuid; result jsonb; image_bytes bytea;
begin
  m := study_community.actor(p_role,p_account);
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  perform pg_advisory_xact_lock(hashtextextended(m.id::text, 0));
  select id into revision from study_community.revisions where author_id = m.id and request_id = p_request;
  if not found then
    if (p_image is null) <> (p_alt is null) or (p_document is not null and (jsonb_typeof(p_document) <> 'object' or octet_length(p_document::text) > 12000))
      or (p_keep_image and (p_edit is null or p_image is not null)) then return jsonb_build_object('error','invalid'); end if;
    if p_keep_image then
      select current_revision into old_revision from study_community.items where id = p_edit and author_id = m.id;
      select image,alt into image_bytes,p_alt from study_community.presentation where revision_id = old_revision;
      if image_bytes is null then return jsonb_build_object('error','stale'); end if;
    elsif p_image is not null then
      if char_length(p_image) > 1000000 then return jsonb_build_object('error','invalid'); end if;
      image_bytes := decode(p_image,'base64');
      if octet_length(image_bytes) not between 1 and 750000 or char_length(btrim(p_alt)) not between 1 and 160 then
        return jsonb_build_object('error','invalid');
      end if;
    end if;
  end if;
  result := public.study_community_submit(p_role,p_account,p_request,p_target,p_edit,p_title,p_body,p_subject,p_kind);
  if result ? 'revisionId' and revision is null and (p_document is not null or image_bytes is not null) then
    insert into study_community.presentation(revision_id,document,image,alt)
      values ((result->>'revisionId')::uuid,p_document,image_bytes,btrim(p_alt));
  end if;
  return result;
end;
$$;

create function study_community.decorate(p_row jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select p_row || coalesce((select jsonb_build_object('document',x.document,'image',
      case when x.alt is not null then jsonb_build_object('revisionId',x.revision_id,'alt',x.alt) end)
    from study_community.presentation x
    where x.revision_id = coalesce((p_row->>'revisionId')::uuid,
      (select current_revision from study_community.items where id = (p_row->>'id')::uuid))
      and p_row->>'body' is not null), '{}'::jsonb)
$$;

create function public.study_community_read_rich(p_role text, p_account uuid, p_scope text, p_target uuid, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb := public.study_community_read(p_role,p_account,p_scope,p_target,p_offset); rows_rich jsonb;
begin
  if result ? 'rows' and p_scope in ('feed','thread','replies','mine','queue','reports','safeguarding') then
    select coalesce(jsonb_agg(study_community.decorate(row) order by n),'[]'::jsonb) into rows_rich
      from jsonb_array_elements(result->'rows') with ordinality as x(row,n);
    result := jsonb_set(result,'{rows}',rows_rich);
    if jsonb_typeof(result->'target') = 'object' then
      result := jsonb_set(result,'{target}',study_community.decorate(result->'target'));
    end if;
  end if;
  return result;
end;
$$;

create function public.study_community_image(p_role text, p_account uuid, p_revision uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m study_community.members := study_community.actor(p_role,p_account); result jsonb;
begin
  if m.id is null then return jsonb_build_object('error','forbidden'); end if;
  select jsonb_build_object('data',encode(x.image,'base64')) into result
  from study_community.presentation x join study_community.revisions r on r.id = x.revision_id
  join study_community.items i on i.id = r.item_id
  where x.revision_id = p_revision and x.alt is not null and r.body is not null and (
    (i.current_revision = r.id and (i.author_id = m.id or exists(select 1 from study_community.visible v where v.id = i.id)
      or (m.moderator and r.status = 'review' and i.removed_at is null)))
    or (m.moderator and exists(select 1 from study_community.reports a where a.revision_id = r.id and a.status = 'open')
      and not exists(select 1 from study_community.reports a where a.revision_id = r.id and a.status in ('escalated','acknowledged')))
    or (m.safeguarding and exists(select 1 from study_community.reports a where a.revision_id = r.id and a.status = 'escalated'))
  );
  return coalesce(result,jsonb_build_object('error','not_found'));
end;
$$;

create function public.study_community_screen_payload(p_revision uuid, p_claim uuid, p_include_image boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role',m.role,'alt',x.alt,'image',case when p_include_image and m.role = 'student' and x.alt is not null then encode(x.image,'base64') end)
  from study_community.jobs j join study_community.revisions r on r.id = j.revision_id
  join study_community.items i on i.current_revision = r.id and i.id = r.item_id
  join study_community.active_members m on m.id = r.author_id
  left join study_community.presentation x on x.revision_id = r.id
  where j.revision_id = p_revision and j.claim_id = p_claim and not j.finished and r.status = 'checking'
    and i.removed_at is null and (i.parent_id is null or exists(select 1 from study_community.visible v where v.id = i.parent_id))
$$;

create function study_community.erase_presentation() returns trigger language plpgsql set search_path = '' as $$
begin
  delete from study_community.presentation where revision_id = new.id;
  return new;
end;
$$;
create trigger study_community_erase_presentation after update of body on study_community.revisions
  for each row when (old.body is not null and new.body is null) execute function study_community.erase_presentation();

revoke all on function public.study_community_submit_rich(text,uuid,uuid,uuid,uuid,text,text,text,text,jsonb,text,text,boolean), public.study_community_read_rich(text,uuid,text,uuid,integer), public.study_community_image(text,uuid,uuid), public.study_community_screen_payload(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.study_community_submit_rich(text,uuid,uuid,uuid,uuid,text,text,text,text,jsonb,text,text,boolean), public.study_community_read_rich(text,uuid,text,uuid,integer), public.study_community_image(text,uuid,uuid), public.study_community_screen_payload(uuid,uuid,boolean) to service_role;
commit;
