begin;

create table public.student_buddy_preferences (
  student_id uuid primary key references public.students(id) on delete cascade,
  buddy text not null check (buddy in ('fox', 'owl', 'rabbit', 'otter')),
  nickname text not null check (char_length(nickname) <= 28)
);
alter table public.student_buddy_preferences enable row level security;
revoke all on public.student_buddy_preferences from public, anon, authenticated, service_role;

create function public.student_buddy_preferences_for_session(p_student uuid, p_buddy text, p_nickname text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare settings public.student_buddy_preferences;
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then return jsonb_build_object('active', false); end if;

  if p_buddy is null then
    select * into settings from public.student_buddy_preferences where student_id = p_student;
  else
    insert into public.student_buddy_preferences (student_id, buddy, nickname)
    values (p_student, p_buddy, p_nickname)
    on conflict (student_id) do update set buddy = excluded.buddy, nickname = excluded.nickname
    returning * into settings;
  end if;

  return jsonb_build_object('active', true, 'preferences', case when settings.student_id is not null
    then jsonb_build_object('buddy', settings.buddy, 'nickname', settings.nickname) end);
end;
$$;
revoke all on function public.student_buddy_preferences_for_session(uuid,text,text) from public, anon, authenticated;
grant execute on function public.student_buddy_preferences_for_session(uuid,text,text) to service_role;

commit;
