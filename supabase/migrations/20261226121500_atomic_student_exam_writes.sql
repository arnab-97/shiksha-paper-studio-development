begin;

create function public.lock_student_exam(p_assessment_id uuid, p_student_id uuid)
returns table (attempt_id uuid, owner_id uuid, paper_id uuid, attempt_status text, can_save boolean, can_submit boolean, answer_sheet_files jsonb)
language plpgsql set search_path = '' as $$
declare t public.student_attempts; exam record; checked_at timestamptz;
begin
  select sa.* into t from public.student_attempts sa
    where sa.assessment_id = p_assessment_id and sa.student_id = p_student_id for update;
  if not found then return; end if;

  select a.owner_id, a.paper_id, a.status, a.starts_at, a.ends_at, p.duration_minutes into exam
    from public.assessments a
    join public.students s on s.id = p_student_id and s.owner_id = a.owner_id and s.is_active
    join public.assessment_assignments aa on aa.assessment_id = a.id and aa.student_id = s.id
    join public.question_papers p on p.id = a.paper_id and p.owner_id = a.owner_id
    where a.id = p_assessment_id for share of a, s, aa, p;
  if not found then return; end if;

  -- Use the clock after acquiring the locks, not the time the request entered the queue.
  checked_at := clock_timestamp();
  return query select t.id, exam.owner_id, exam.paper_id, t.status,
    t.status = 'in_progress' and exam.status in ('live','scheduled')
      and (exam.starts_at is null or exam.starts_at <= checked_at)
      and (exam.ends_at is null or exam.ends_at > checked_at)
      and t.started_at + make_interval(mins => exam.duration_minutes, secs => greatest(0,t.paused_seconds)) > checked_at,
    exam.status in ('live','scheduled','closed') and (exam.starts_at is null or exam.starts_at <= checked_at),
    t.answer_sheet_files;
end;
$$;

create function public.save_student_exam_responses(p_assessment_id uuid, p_student_id uuid, p_updates jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare exam record; question_count integer; saved integer;
begin
  select * into exam from public.lock_student_exam(p_assessment_id,p_student_id);
  if not found then return jsonb_build_object('error','not_found'); end if;
  if not exam.can_save then return jsonb_build_object('error','closed'); end if;
  if jsonb_typeof(p_updates) is distinct from 'array' or jsonb_array_length(p_updates) > 200 then
    return jsonb_build_object('error','invalid');
  end if;

  select count(*) into question_count from (
    select q.id from public.questions q
    where q.owner_id = exam.owner_id and q.paper_id = exam.paper_id and q.approval_status = 'approved'
      and q.id in (select x.question_id from jsonb_to_recordset(p_updates) x(question_id uuid, response jsonb)
        where jsonb_typeof(x.response) in ('string','object'))
    for share of q
  ) allowed;
  if question_count <> jsonb_array_length(p_updates) then return jsonb_build_object('error','invalid'); end if;

  insert into public.student_responses as sr(attempt_id,question_id,response,updated_at)
    select exam.attempt_id,x.question_id,x.response,clock_timestamp()
    from jsonb_to_recordset(p_updates) x(question_id uuid,response jsonb)
    on conflict (attempt_id,question_id) do update set response = excluded.response, updated_at = excluded.updated_at;
  get diagnostics saved = row_count;
  return jsonb_build_object('saved',saved);
end;
$$;

create function public.append_student_exam_response_file(p_assessment_id uuid, p_student_id uuid, p_question_id uuid, p_file jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare exam record; stored jsonb; files jsonb; answer text; prefix text;
begin
  select * into exam from public.lock_student_exam(p_assessment_id,p_student_id);
  if not found then return jsonb_build_object('error','not_found'); end if;
  if not exam.can_save then return jsonb_build_object('error','closed'); end if;
  perform 1 from public.questions q where q.id = p_question_id and q.owner_id = exam.owner_id and q.paper_id = exam.paper_id
    and q.approval_status = 'approved' and regexp_replace(lower(q.question_type),'[ /-]','_','g') not in ('multiple_choice','mcq','true_false','truefalse') for share;
  if not found then return jsonb_build_object('error','invalid'); end if;
  prefix := exam.owner_id || '/assessment-submissions/' || p_assessment_id || '/' || p_student_id || '/' || exam.attempt_id || '/' || p_question_id || '/';
  if left(p_file->>'path',length(prefix)) is distinct from prefix
    or substring(p_file->>'path' from length(prefix) + 1) !~ '^[0-9a-f-]{36}\.(pdf|jpg|png)$'
    or coalesce(p_file->>'mimeType','') not in ('application/pdf','image/jpeg','image/png')
    or coalesce(char_length(p_file->>'fileName'),0) not between 1 and 180 then
    return jsonb_build_object('error','invalid');
  end if;

  select r.response into stored from public.student_responses r where r.attempt_id = exam.attempt_id and r.question_id = p_question_id;
  answer := case when jsonb_typeof(stored) = 'string' then stored #>> '{}' else coalesce(stored->>'text','') end;
  files := case when jsonb_typeof(stored->'answerFiles') = 'array' then stored->'answerFiles' else '[]'::jsonb end;
  if files @> jsonb_build_array(p_file) then return jsonb_build_object('answerFiles',files); end if;
  if jsonb_array_length(files) >= 8 then return jsonb_build_object('error','limit'); end if;
  files := files || jsonb_build_array(p_file);
  insert into public.student_responses(attempt_id,question_id,response,updated_at)
    values(exam.attempt_id,p_question_id,jsonb_build_object('text',answer,'answerFiles',files),clock_timestamp())
    on conflict (attempt_id,question_id) do update set response = excluded.response, updated_at = excluded.updated_at;
  return jsonb_build_object('answerFiles',files);
end;
$$;

create or replace function public.append_assessment_answer_sheet(p_assessment_id uuid, p_student_id uuid, p_file jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare exam record; prefix text; bytes integer; used_bytes integer;
begin
  select * into exam from public.lock_student_exam(p_assessment_id,p_student_id);
  if not found or not exam.can_save then return jsonb_build_object('error','unavailable'); end if;
  prefix := exam.owner_id || '/assessment-submissions/' || p_assessment_id || '/' || p_student_id || '/' || exam.attempt_id || '/answer-sheet/';
  bytes := (p_file->>'size')::integer;
  if bytes is null or bytes not between 8 and 4194304 or left(p_file->>'path', length(prefix)) is distinct from prefix
    or substring(p_file->>'path' from length(prefix) + 1) !~ '^[0-9a-f-]{36}\.(pdf|jpg|png)$'
    or coalesce(p_file->>'mimeType','') not in ('application/pdf','image/jpeg','image/png')
    or coalesce(char_length(p_file->>'fileName'),0) not between 1 and 180 then
    return jsonb_build_object('error','invalid_file');
  end if;
  if exam.answer_sheet_files @> jsonb_build_array(p_file) then return jsonb_build_object('answerSheetFiles',exam.answer_sheet_files); end if;
  select coalesce(sum((f->>'size')::integer),0) into used_bytes from jsonb_array_elements(exam.answer_sheet_files) f;
  if jsonb_array_length(exam.answer_sheet_files) >= 8 or used_bytes + bytes > 20971520 then return jsonb_build_object('error','limit'); end if;
  update public.student_attempts set answer_sheet_files = answer_sheet_files || jsonb_build_array(p_file)
    where id = exam.attempt_id returning answer_sheet_files into exam.answer_sheet_files;
  return jsonb_build_object('answerSheetFiles',exam.answer_sheet_files);
end;
$$;

create function public.normalize_student_exam_answer(value text) returns text
language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(coalesce(value,''),'[[:space:] ﻿]+',' ','g')))
$$;

create function public.finalize_student_exam(p_assessment_id uuid, p_student_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare exam record; has_sheet boolean; needs_manual boolean; total numeric;
begin
  select * into exam from public.lock_student_exam(p_assessment_id,p_student_id);
  if not found then return jsonb_build_object('error','not_found'); end if;
  if exam.attempt_status in ('submitted','evaluated') then
    return jsonb_build_object('attemptId',exam.attempt_id,'ownerId',exam.owner_id,'alreadySubmitted',true);
  end if;
  if exam.attempt_status <> 'in_progress' or not exam.can_submit then return jsonb_build_object('error','closed'); end if;
  has_sheet := jsonb_array_length(exam.answer_sheet_files) > 0;

  -- Reading responses, assigning marks and freezing the attempt are one transaction under the save lock.
  with answers as materialized (
    select q.options,q.marks,r.id as response_id,
      public.normalize_student_exam_answer(case jsonb_typeof(r.response)
        when 'string' then r.response #>> '{}' when 'object' then r.response->>'text' end) as answer,
      public.normalize_student_exam_answer(q.correct_answer) as correct,
      q.correct_answer is null or regexp_replace(lower(q.question_type),'[ /-]','_','g') not in
        ('multiple_choice','mcq','true_false','truefalse','fill_in_the_blank','fill_blank')
        or case when jsonb_typeof(r.response->'answerFiles') = 'array' then jsonb_array_length(r.response->'answerFiles') > 0 else false end as manual
    from public.questions q left join public.student_responses r on r.question_id = q.id and r.attempt_id = exam.attempt_id
    where q.owner_id = exam.owner_id and q.paper_id = exam.paper_id and q.approval_status = 'approved'
  ), grades as materialized (
    select a.response_id,a.manual,case
      when a.manual or (has_sheet and a.answer = '') then null
      when a.answer = '' or a.correct = '' then 0
      when a.answer = a.correct or exists (
        select 1 from lateral (
          select opt,n from jsonb_array_elements(case when jsonb_typeof(a.options) = 'array' then a.options else '[]'::jsonb end)
            with ordinality as options(opt,n)
          where jsonb_typeof(opt) in ('string','object') and a.answer in (
            n::text, case when n <= 26 then lower(chr(64+n::integer)) end,
            public.normalize_student_exam_answer(case when jsonb_typeof(opt) = 'string' then opt #>> '{}' end),
            public.normalize_student_exam_answer(opt->>'value'),public.normalize_student_exam_answer(opt->>'id'),
            public.normalize_student_exam_answer(opt->>'label'),public.normalize_student_exam_answer(opt->>'text'))
          order by n limit 1
        ) selected
        where a.correct in (n::text, case when n <= 26 then lower(chr(64+n::integer)) end)
          or exists (select 1 from jsonb_each_text(case when jsonb_typeof(opt) = 'object' then opt else '{}'::jsonb end) aliases
            where public.normalize_student_exam_answer(aliases.value) = a.correct)
      ) then a.marks else 0 end as awarded
    from answers a
  ), updated as (
    update public.student_responses r set awarded_marks = g.awarded
    from grades g where r.id = g.response_id and g.awarded is not null returning r.awarded_marks
  )
  select coalesce((select sum(awarded_marks) from updated),0), has_sheet or coalesce((select bool_or(manual) from grades),false)
    into total,needs_manual;

  update public.student_attempts set status = case when needs_manual then 'submitted' else 'evaluated' end,
    submitted_at = clock_timestamp(), score = total where id = exam.attempt_id;
  return jsonb_build_object('attemptId',exam.attempt_id,'ownerId',exam.owner_id,'needsManualGrading',needs_manual);
end;
$$;

revoke all on function public.lock_student_exam(uuid,uuid), public.normalize_student_exam_answer(text) from public, anon, authenticated, service_role;
revoke all on function public.save_student_exam_responses(uuid,uuid,jsonb), public.append_student_exam_response_file(uuid,uuid,uuid,jsonb),
  public.append_assessment_answer_sheet(uuid,uuid,jsonb), public.finalize_student_exam(uuid,uuid) from public, anon, authenticated;
grant execute on function public.save_student_exam_responses(uuid,uuid,jsonb), public.append_student_exam_response_file(uuid,uuid,uuid,jsonb),
  public.append_assessment_answer_sheet(uuid,uuid,jsonb), public.finalize_student_exam(uuid,uuid) to service_role;

commit;
