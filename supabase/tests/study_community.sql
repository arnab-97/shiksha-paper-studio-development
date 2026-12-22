begin;

create function pg_temp.require(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Community regression: %', label; end if;
end;
$$;

do $$
declare
  student uuid := gen_random_uuid();
  peer uuid := gen_random_uuid();
  inactive uuid := gen_random_uuid();
  teacher uuid := gen_random_uuid();
  moderator uuid := gen_random_uuid();
  safeguard uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  request uuid := gen_random_uuid();
  post jsonb;
  post_id uuid;
  revision uuid;
  edited uuid;
  claim jsonb;
  comment_id uuid;
  comment_revision uuid;
  reply_id uuid;
  reply_revision uuid;
  report_id uuid;
  notice uuid;
  outcome jsonb;
  attempt integer;
begin
  insert into auth.users(id) values (teacher),(moderator),(safeguard),(outsider);
  insert into public.students(id,owner_id,full_name,student_id,password_hash,class_level,is_active) values
    (student,teacher,'Synthetic student','community-test-1','unused',8,true),
    (peer,moderator,'Synthetic peer','community-test-2','unused',8,true),
    (inactive,teacher,'Synthetic late student','community-test-3','unused',8,false);
  insert into study_community.members(student_id,role) values (student,'student'),(peer,'student'),(inactive,'student');
  insert into study_community.members(teacher_id,role,moderator,safeguarding) values (teacher,'teacher',true,false),(moderator,'teacher',true,false),(safeguard,'teacher',false,true);

  perform pg_temp.require(not has_schema_privilege('authenticated','study_community','usage'), 'browser cannot reach private schema');
  perform pg_temp.require(not has_function_privilege('anon','public.study_community_read(text,uuid,text,uuid,integer)','execute'), 'guest cannot call reads');
  perform pg_temp.require(not has_function_privilege('authenticated','public.study_community_finish(uuid,uuid,text)','execute'), 'browser cannot publish');
  perform pg_temp.require(not has_function_privilege('authenticated','public.study_community_submit(text,uuid,uuid,uuid,uuid,text,text,text,text)','execute'), 'browser cannot supply actor ID');
  perform pg_temp.require(has_function_privilege('service_role','public.study_community_submit(text,uuid,uuid,uuid,uuid,text,text,text,text)','execute'), 'server can submit');
  perform pg_temp.require(public.study_community_read('student',inactive,'feed')->>'error' = 'forbidden', 'inactive student denied');
  perform pg_temp.require(public.study_community_read('teacher',outsider,'feed')->>'error' = 'forbidden', 'unverified teacher denied');
  perform pg_temp.require(public.study_community_read('student',student,'queue')->>'error' = 'forbidden', 'student cannot read teacher queue');
  perform pg_temp.require(public.study_community_read('teacher',moderator,'safeguarding')->>'error' = 'forbidden', 'moderation does not imply safeguarding');

  perform pg_temp.require(public.study_community_submit('student',student,gen_random_uuid(),null,null,'Invalid','   ','Math','Question')->>'error' = 'invalid', 'invalid form does not reserve cooldown');
  perform pg_temp.require(public.study_community_draft('student',student,null,'{"body":"Private draft"}')->>'ok' = 'true','pending draft saved');
  perform pg_temp.require(public.study_community_draft('student',peer,null)->>'draft' is null,'draft is not shared');
  post := public.study_community_submit('student',student,request,null,null,'A fraction question','How can I add unlike fractions?','Math','Question');
  post_id := (post->>'itemId')::uuid; revision := (post->>'revisionId')::uuid;
  perform pg_temp.require(post_id is not null and (post->>'retryAt')::timestamptz > now() + interval '14 minutes', 'valid student submission acquires cooldown');
  perform pg_temp.require(public.study_community_submit('student',student,request,null,null,'A fraction question','How can I add unlike fractions?','Math','Question') = post,'submission replay returns same revision');
  perform pg_temp.require(public.study_community_read('teacher',moderator,'thread',post_id)->>'error' = 'not_found','pending direct URL hidden');
  perform pg_temp.require(jsonb_array_length(public.study_community_read('student',peer,'mine')->'rows') = 0,'pending text is not shared with another author');
  perform pg_temp.require(public.study_community_reserve_dispatch(revision) and not public.study_community_reserve_dispatch(revision), 'dispatch can only be reserved once');
  claim := public.study_community_claim(revision);
  perform pg_temp.require(claim->>'body' = 'How can I add unlike fractions?' and public.study_community_claim(revision) is null, 'workflow claim is exclusive');
  perform pg_temp.require(public.study_community_finish(revision,gen_random_uuid(),'pass') = 'done','stale worker claim is rejected');
  perform pg_temp.require(public.study_community_finish(revision,(claim->>'claimId')::uuid,'manual_only') = 'done','manual only result stored');
  perform pg_temp.require(public.study_community_read('student',student,'mine')->'rows'->0->>'reason' = 'ai_unavailable','author sees manual review reason');
  perform pg_temp.require(jsonb_array_length(public.study_community_read('student',peer,'notices')->'rows') = 0,'no notification before publication');
  perform pg_temp.require(public.study_community_submit('student',student,gen_random_uuid(),null,post_id,'Edit','An improved question','Math','Question')->>'error' = 'cooldown','resubmission shares same cooldown');
  update study_community.members set next_submission_at = clock_timestamp() where student_id = student;
  edited := (public.study_community_submit('student',student,gen_random_uuid(),null,post_id,'Edit','An improved question','Math','Question')->>'revisionId')::uuid;
  perform pg_temp.require(edited is not null and edited <> revision,'edited revision is immutable and time boundary works');
  perform pg_temp.require(public.study_community_review('teacher',moderator,revision,null,'approve',null)->>'error' = 'stale','stale moderation decision is rejected');
  claim := public.study_community_claim(edited);
  perform pg_temp.require(public.study_community_finish(edited,(claim->>'claimId')::uuid,'manual_only') = 'done','edited revision must be screened again');
  perform pg_temp.require(public.study_community_review('teacher',moderator,edited,null,'approve',null)->>'ok' = 'true','verified teacher can approve');
  perform pg_temp.require(public.study_community_review('teacher',moderator,edited,null,'approve',null)->>'error' = 'stale','repeat approval does not republish');
  perform pg_temp.require(public.study_community_read('student',peer,'thread',post_id)->'target'->>'body' = 'An improved question','cross-roster student can read published thread');
  perform pg_temp.require(public.study_community_read('student',peer,'thread',post_id)->'target'->>'author_id' is null,'public response omits owner metadata');
  notice := (public.study_community_read('student',peer,'notices')->'rows'->0->>'id')::uuid;
  perform pg_temp.require(notice is not null and (public.study_community_read('teacher',teacher,'notices')->>'unread')::int = 1, 'one shared notice for students and educators');
  perform pg_temp.require(public.study_community_receipt('student',peer,notice)->>'ok' = 'true', 'read receipt saved');
 perform pg_temp.require((public.study_community_read('student',peer,'unread')->>'unread')::int = 0, 'read receipt changes only own count');
  update public.students set is_active = true where id = inactive;
  perform pg_temp.require((public.study_community_read('student',inactive,'unread')->>'unread')::int = 0 and public.study_community_receipt('student',inactive,notice)->>'error' = 'not_found', 'late active member does not receive earlier notices');
  perform pg_temp.require(public.study_community_submit('student',student,gen_random_uuid(),post_id,null,null,'A comment',null,null)->>'error' = 'cooldown', 'comment shares posting cooldown');

  perform pg_temp.require(public.study_community_interact('student',peer,post_id,'like')->>'ok' = 'true','eligible peer can like');
  perform pg_temp.require(public.study_community_interact('student',peer,post_id,'like')->>'ok' = 'true','repeat like is idempotent');
  perform pg_temp.require((public.study_community_read('student',peer,'thread',post_id)->'target'->>'likes')::int = 1,'one like per member');
  perform pg_temp.require(public.study_community_interact('student',peer,post_id,'unlike')->>'ok' = 'true','unlike works');
  outcome := public.study_community_submit('teacher',teacher,gen_random_uuid(),post_id,null,null,'Try a common denominator.',null,null);
  comment_id := (outcome->>'itemId')::uuid; comment_revision := (outcome->>'revisionId')::uuid;
  perform pg_temp.require(comment_id is not null,'teacher can submit comment');
  claim := public.study_community_claim(comment_revision);
  perform pg_temp.require(public.study_community_finish(comment_revision,(claim->>'claimId')::uuid,'manual_only') = 'done','comment must be checked');
  perform pg_temp.require(public.study_community_review('teacher',teacher,comment_revision,null,'approve',null)->>'error' = 'forbidden','teacher cannot approve own comment');
  perform pg_temp.require(jsonb_array_length(public.study_community_read('teacher',moderator,'thread',post_id)->'rows') = 0,'pending comments invisible');
  perform pg_temp.require(public.study_community_review('teacher',moderator,comment_revision,null,'approve',null)->>'ok' = 'true','separate moderator can approve comment');
  outcome := public.study_community_submit('student',peer,gen_random_uuid(),comment_id,null,null,'That helped, thank you.',null,null);
  reply_id := (outcome->>'itemId')::uuid; reply_revision := (outcome->>'revisionId')::uuid;
  claim := public.study_community_claim(reply_revision);
  perform pg_temp.require(public.study_community_finish(reply_revision,(claim->>'claimId')::uuid,'manual_only') = 'done','reply screened');
  perform pg_temp.require(public.study_community_review('teacher',moderator,reply_revision,null,'approve',null)->>'ok' = 'true','reply publishes');
  perform pg_temp.require(public.study_community_submit('student',inactive,gen_random_uuid(),reply_id,null,null,'Too deep',null,null)->>'error' = 'invalid','only one level of replies');
  perform pg_temp.require((select count(*) from study_community.notices) = 1,'comments and replies do not notify');
  perform pg_temp.require(public.study_community_interact('student',student,comment_id,'report','unsafe')->>'ok' = 'true','student can report');
  report_id := (public.study_community_read('teacher',moderator,'reports')->'rows'->0->>'id')::uuid;
  perform pg_temp.require(public.study_community_review('teacher',moderator,comment_revision,report_id,'escalate',null)->>'ok' = 'true','serious report hides and escalates');
  perform pg_temp.require(public.study_community_read('student',peer,'replies',comment_id)->>'error' = 'not_found','hidden parent hides replies');
  perform pg_temp.require(public.study_community_review('teacher',safeguard,comment_revision,report_id,'acknowledge',null)->>'ok' = 'true','safeguarding can acknowledge');
  perform pg_temp.require(public.study_community_interact('student',peer,post_id,'report','privacy')->>'ok' = 'true','report of published root accepted');
  report_id := (public.study_community_read('teacher',moderator,'reports')->'rows'->0->>'id')::uuid;
  perform pg_temp.require(public.study_community_review('teacher',moderator,edited,report_id,'remove',null)->>'ok' = 'true','published post can be removed');
  perform pg_temp.require((public.study_community_read('teacher',teacher,'notices')->>'unread')::int = 0,'removed posts no longer appear in notices');
  perform pg_temp.require(public.study_community_receipt('student',student,notice)->>'error' = 'not_found','stale notice cannot be updated');

  outcome := public.study_community_submit('student',inactive,gen_random_uuid(),null,null,'Privacy example','Send to synthetic@example.com','Math','Question');
  revision := (outcome->>'revisionId')::uuid;
  claim := public.study_community_claim(revision);
  perform pg_temp.require(public.study_community_finish(revision,(claim->>'claimId')::uuid,'privacy') = 'done','local privacy failure completes');
  perform pg_temp.require(public.study_community_review('teacher',moderator,revision,null,'approve',null)->>'error' = 'stale','confirmed privacy cannot be overridden');
  update study_community.revisions set decided_at = now() - interval '15 days' where id = revision;
  perform public.study_community_maintenance();
  perform pg_temp.require((select body is null from study_community.revisions r where r.id = revision),'privacy content is scrubbed, decision retained');

  update study_community.members set next_submission_at = now() - interval '1 second' where student_id = inactive;
  outcome := public.study_community_submit('student',inactive,gen_random_uuid(),null,null,'Outage test','How can I compare these fractions?','Math','Question');
  revision := (outcome->>'revisionId')::uuid;
  for attempt in 1..3 loop
    claim := public.study_community_claim(revision);
    perform pg_temp.require(public.study_community_finish(revision,(claim->>'claimId')::uuid,'failure') = case when attempt < 3 then 'retry' else 'done' end,'worker outage retry bounded');
    update study_community.jobs set available_at = now() - interval '1 second' where revision_id = revision;
  end loop;
  perform pg_temp.require(public.study_community_read('student',inactive,'mine')->'rows'->0->>'reason' = 'ai_unavailable','outage routes to manual review');
end;
$$;
rollback;
