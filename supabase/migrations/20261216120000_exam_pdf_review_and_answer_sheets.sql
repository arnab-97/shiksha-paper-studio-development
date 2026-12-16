begin;

alter table public.questions
  add column source_position integer check (source_position > 0),
  add column section_heading text check (char_length(section_heading) between 1 and 180);
alter table public.question_papers alter column total_marks type numeric;
alter table public.student_attempts
  add column answer_sheet_files jsonb not null default '[]'::jsonb
  check (jsonb_typeof(answer_sheet_files) = 'array' and jsonb_array_length(answer_sheet_files) <= 8);

create function public.save_paper_question_review(p_paper_id uuid, p_question_id uuid, p_changes jsonb, p_decisions jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_status text;
  v_changed integer;
  v_count integer;
  v_marks numeric;
begin
  select status into v_status from public.question_papers where id = p_paper_id and owner_id = v_owner for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if v_status not in ('draft', 'review') then return jsonb_build_object('error', 'finalized'); end if;

  if p_question_id is not null then
    update public.questions set
      question_text = p_changes->>'question_text', marks = (p_changes->>'marks')::numeric,
      section_heading = nullif(p_changes->>'section_heading', ''),
      approval_status = 'pending', verification_status = 'requires_review'
    where id = p_question_id and paper_id = p_paper_id and owner_id = v_owner;
    if not found then return jsonb_build_object('error', 'not_found'); end if;
    v_changed := 1;
  else
    if exists (select 1 from jsonb_to_recordset(p_decisions) as d(id uuid, status text)
      where not exists (select 1 from public.questions q where q.id = d.id and q.paper_id = p_paper_id and q.owner_id = v_owner)) then
      return jsonb_build_object('error', 'not_found');
    end if;
    update public.questions q set approval_status = d.status,
      verification_status = case when d.status = 'approved' then 'verified' else 'requires_review' end
    from jsonb_to_recordset(p_decisions) as d(id uuid, status text)
    where q.id = d.id and q.paper_id = p_paper_id and q.owner_id = v_owner;
    get diagnostics v_changed = row_count;
  end if;

  select count(*), sum(marks), case when bool_and(approval_status = 'approved') then 'approved' else 'review' end
    into v_count, v_marks, v_status from public.questions where paper_id = p_paper_id and owner_id = v_owner;
  update public.question_papers set status = v_status, question_count = v_count, total_marks = v_marks, updated_at = now()
    where id = p_paper_id and owner_id = v_owner;
  return jsonb_build_object('saved', v_changed, 'paperStatus', v_status, 'marksTotal', v_marks);
end;
$$;
revoke all on function public.save_paper_question_review(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_paper_question_review(uuid, uuid, jsonb, jsonb) to authenticated;

create function public.append_assessment_answer_sheet(p_assessment_id uuid, p_student_id uuid, p_file jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_attempt public.student_attempts%rowtype;
  v_prefix text;
  v_bytes integer;
  v_used integer;
begin
  select t.* into v_attempt from public.student_attempts t
    join public.assessments a on a.id = t.assessment_id
    join public.students s on s.id = t.student_id and s.owner_id = a.owner_id and s.is_active
    join public.assessment_assignments aa on aa.assessment_id = a.id and aa.student_id = s.id
    join public.question_papers p on p.id = a.paper_id and p.owner_id = a.owner_id
    where t.assessment_id = p_assessment_id and t.student_id = p_student_id and t.status = 'in_progress'
      and a.status in ('live', 'scheduled') and (a.ends_at is null or a.ends_at > clock_timestamp())
      and t.started_at + make_interval(secs => p.duration_minutes * 60 + t.paused_seconds) > clock_timestamp()
    for update of t;
  if not found then return jsonb_build_object('error', 'unavailable'); end if;
  v_prefix := (select a.owner_id from public.assessments a where a.id = p_assessment_id)::text || '/assessment-submissions/' || p_assessment_id || '/' || p_student_id || '/' || v_attempt.id || '/answer-sheet/';
  v_bytes := (p_file->>'size')::integer;
  if v_bytes is null or v_bytes < 8 or left(p_file->>'path', length(v_prefix)) is distinct from v_prefix
    or substring(p_file->>'path' from length(v_prefix) + 1) !~ '^[0-9a-f-]{36}\.(pdf|jpg|png)$'
    or coalesce(p_file->>'mimeType', '') not in ('application/pdf', 'image/jpeg', 'image/png')
    or coalesce(char_length(p_file->>'fileName'), 0) not between 1 and 180 then
    return jsonb_build_object('error', 'invalid_file');
  end if;
  if v_attempt.answer_sheet_files @> jsonb_build_array(p_file) then return jsonb_build_object('answerSheetFiles', v_attempt.answer_sheet_files); end if;
  select coalesce(sum((f->>'size')::integer), 0) into v_used from jsonb_array_elements(v_attempt.answer_sheet_files) f;
  if jsonb_array_length(v_attempt.answer_sheet_files) >= 8 or v_used + v_bytes > 20971520 then
    return jsonb_build_object('error', 'limit');
  end if;
  update public.student_attempts set answer_sheet_files = answer_sheet_files || jsonb_build_array(p_file)
    where id = v_attempt.id returning answer_sheet_files into v_attempt.answer_sheet_files;
  return jsonb_build_object('answerSheetFiles', v_attempt.answer_sheet_files);
end;
$$;
revoke all on function public.append_assessment_answer_sheet(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.append_assessment_answer_sheet(uuid, uuid, jsonb) to service_role;

commit;
