begin;
alter table public.student_character_usage drop constraint student_character_usage_sketches_check;
alter table public.student_character_usage add constraint student_character_usage_sketches_check check (sketches between 1 and 15);
create or replace function public.create_student_character(p_student uuid, p_id uuid, p_title text, p_sketch bytea)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', timezone('Asia/Kolkata', now()))::date;
  v_used integer;
begin
  perform 1 from public.students where id = p_student and is_active for share;
  if not found then raise exception 'Inactive student' using errcode = 'CH001'; end if;
  insert into public.student_characters (student_id, id, title, sketch_png)
  values (p_student, p_id, p_title, p_sketch) on conflict (student_id, id) do nothing;
  if not found then
    select sketches into v_used from public.student_character_usage where student_id = p_student and month_start = v_month;
    return coalesce(v_used, 0);
  end if;
  insert into public.student_character_usage as counter (student_id, month_start, sketches)
  values (p_student, v_month, 1)
  on conflict (student_id, month_start) do update set sketches = counter.sketches + 1 where counter.sketches < 15
  returning sketches into v_used;
  if not found then raise exception 'Monthly sketch limit reached' using errcode = 'CH002'; end if;
  return v_used;
end;
$$;
commit;
