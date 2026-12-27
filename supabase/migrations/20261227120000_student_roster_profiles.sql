begin;

create table public.student_profile_handles (
  student_id uuid primary key references public.students(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9_-]{2,23}$')
);
alter table public.student_profile_handles enable row level security;
revoke all on public.student_profile_handles from public, anon, authenticated, service_role;
grant select, insert, update on public.student_profile_handles to service_role;

create function study_community.roster_profile_id(p_viewer uuid, p_student uuid, p_username text) returns uuid
language sql stable set search_path = '' as $$
  select peer.id
  from public.students viewer
  join public.students peer on peer.owner_id = viewer.owner_id and peer.is_active
  left join public.student_profile_handles h on h.student_id = peer.id
  where viewer.id = p_viewer and viewer.is_active
    and (peer.id = p_student or (p_student is null and h.username = p_username))
$$;
revoke all on function study_community.roster_profile_id(uuid,uuid,text) from public, anon, authenticated, service_role;

create function public.student_roster_profile(p_viewer uuid, p_student uuid, p_username text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.full_name, 'classLevel', s.class_level, 'section', s.section, 'username', h.username,
    'level', 1 + coalesce(p.xp, 0) / 100, 'frame', p.equipped_frame, 'banner', p.equipped_banner, 'theme', p.equipped_theme,
    'avatarVersion', a.updated_at,
    'badgeIds', array(select b.badge_id from public.student_badge_history b where b.student_id = s.id
      and b.month_start = date_trunc('month', now() at time zone 'Asia/Kolkata')::date order by b.stars_awarded desc, b.badge_id)
  )
  from public.students s
  left join public.student_profile_handles h on h.student_id = s.id
  left join public.student_progress p on p.student_id = s.id
  left join public.student_avatars a on a.student_id = s.id
  where s.id = study_community.roster_profile_id(p_viewer, p_student, p_username)
$$;

create function public.student_roster_profile_avatar(p_viewer uuid, p_student uuid) returns bytea
language sql stable security definer set search_path = '' as $$
  select a.avatar_png from public.student_avatars a
  where a.student_id = study_community.roster_profile_id(p_viewer, p_student, null)
$$;

create function public.student_set_profile_username(p_student uuid, p_username text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then return null; end if;
  insert into public.student_profile_handles (student_id, username) values (p_student, p_username)
    on conflict (student_id) do update set username = excluded.username;
  return p_username;
end
$$;

create function study_community.with_roster_profile(p_row jsonb, p_viewer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((
    select p_row || jsonb_build_object('displayName', peer.full_name, 'profileId', peer.id, 'profileUsername', h.username)
    from study_community.items i
    join study_community.active_members m on m.id = i.author_id and m.role = 'student'
    join public.students peer on peer.id = study_community.roster_profile_id(p_viewer, m.student_id, null)
    left join public.student_profile_handles h on h.student_id = peer.id
    where i.id = (p_row->>'id')::uuid
  ), p_row)
$$;
revoke all on function study_community.with_roster_profile(jsonb,uuid) from public, anon, authenticated, service_role;

create function public.study_community_read_roster(p_account uuid, p_scope text, p_target uuid, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare payload jsonb;
begin
  if p_scope is null or p_scope not in ('feed', 'thread', 'replies', 'mine') then return jsonb_build_object('error', 'invalid'); end if;
  payload := public.study_community_read_rich('student', p_account, p_scope, p_target, p_offset);
  if payload ? 'error' then return payload; end if;
  payload := jsonb_set(payload, '{rows}', (select coalesce(jsonb_agg(study_community.with_roster_profile(row, p_account) order by ord), '[]'::jsonb)
    from jsonb_array_elements(payload->'rows') with ordinality as entry(row, ord)));
  if jsonb_typeof(payload->'target') = 'object' then
    payload := jsonb_set(payload, '{target}', study_community.with_roster_profile(payload->'target', p_account));
  end if;
  return payload;
end
$$;

revoke all on function public.student_roster_profile(uuid,uuid,text), public.student_roster_profile_avatar(uuid,uuid), public.student_set_profile_username(uuid,text), public.study_community_read_roster(uuid,text,uuid,integer) from public, anon, authenticated, service_role;
grant execute on function public.student_roster_profile(uuid,uuid,text), public.student_roster_profile_avatar(uuid,uuid), public.student_set_profile_username(uuid,text), public.study_community_read_roster(uuid,text,uuid,integer) to service_role;

commit;
