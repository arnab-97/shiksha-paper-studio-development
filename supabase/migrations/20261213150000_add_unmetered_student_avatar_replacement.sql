begin;

create or replace function public.replace_student_avatar(p_student uuid, p_png bytea)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated_at timestamptz;
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then
    raise exception 'Inactive student' using errcode = 'CH001';
  end if;

  if p_png is null or octet_length(p_png) < 33 or octet_length(p_png) > 800000 then
    raise exception 'Invalid avatar image' using errcode = '22023';
  end if;

  insert into public.student_avatars (student_id, avatar_png)
  values (p_student, p_png)
  on conflict (student_id) do update
    set avatar_png = excluded.avatar_png,
        updated_at = now()
  returning updated_at into v_updated_at;

  return v_updated_at;
end;
$$;

revoke all on function public.replace_student_avatar(uuid, bytea) from public, anon, authenticated, service_role;
grant execute on function public.replace_student_avatar(uuid, bytea) to service_role;

commit;
