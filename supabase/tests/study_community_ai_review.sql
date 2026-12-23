begin;

do $$
declare
  teacher uuid := gen_random_uuid(); student uuid := gen_random_uuid(); other_student uuid := gen_random_uuid(); moderator uuid := gen_random_uuid();
  result jsonb; post_id uuid; comment_id uuid; reply_id uuid; filtered_id uuid; rev uuid; claim uuid; member_id uuid;
begin
  insert into auth.users(id,is_anonymous,email,raw_user_meta_data) values
    (teacher,false,'synthetic-educator@example.test','{"full_name":"Synthetic educator"}'),
    (moderator,false,'synthetic-moderator@example.test','{"full_name":"invalid@example.test"}');
  insert into public.students(id,owner_id,full_name,student_id,password_hash,class_level,is_active) values
    (student,teacher,'Synthetic student','review-test-a','unused',8,true), (other_student,teacher,'Synthetic peer','review-test-b','unused',8,true);
  assert public.study_community_join('teacher',teacher)->>'displayName' = 'Synthetic educator';
  result := public.study_community_join('teacher',moderator);
  assert result->>'displayName' = 'synthetic-moderator';
  update study_community.members set moderator=true where id = (result->>'cacheKey')::uuid;
  perform public.study_community_join('student',other_student);
  result := public.study_community_join('student',student);
  assert result->>'displayName' = 'Synthetic student';
  member_id := (result->>'cacheKey')::uuid;
  assert not has_function_privilege('authenticated','public.study_community_read_rich(text,uuid,text,uuid,integer)','execute');
  assert not has_function_privilege('anon','public.study_community_join(text,uuid)','execute');
  assert not has_function_privilege('service_role','study_community.display_name(uuid)','execute');
  assert public.study_community_read_rich('student',gen_random_uuid(),'feed',null,0)->>'error' = 'forbidden';
  assert not has_function_privilege('anon','public.study_community_delete_post(text,uuid,uuid)','execute');
  assert not has_function_privilege('authenticated','public.study_community_ai_review_settings(text,uuid,boolean)','execute');
  assert public.study_community_ai_review_settings('teacher',teacher,true)->>'error' = 'forbidden';
  assert public.study_community_ai_review_settings('student',student,true)->>'error' = 'forbidden';
  assert public.study_community_ai_review_settings('teacher',moderator)->>'enabled' = 'false';
  result := public.study_community_post('student',student,gen_random_uuid(),null,null,'Triangles','How do you find the area?','Math','Question',null,null,null,false);
  post_id := (result->>'itemId')::uuid;
  assert result->>'status' = 'published';
  assert public.study_community_read('student',student,'thread',post_id)#>>'{target,own}' = 'true';
  assert public.study_community_read('student',other_student,'thread',post_id)#>>'{target,own}' = 'false';
  assert public.study_community_read_rich('student',other_student,'feed',null,0)#>>'{rows,0,displayName}' = 'Synthetic student';
  assert public.study_community_read_rich('student',student,'mine',null,0)#>>'{rows,0,displayName}' = 'Synthetic student';
  update public.students set full_name = 'Updated synthetic student' where id = student;
  assert public.study_community_read_rich('student',other_student,'thread',post_id,0)#>>'{target,displayName}' = 'Updated synthetic student';
  assert public.study_community_delete_post('student',other_student,post_id)->>'error' = 'not_found';
  assert public.study_community_ai_review_settings('teacher',moderator,true)->>'enabled' = 'true';
  assert public.study_community_ai_review_settings('teacher',moderator)->>'enabled' = 'true';

  result := public.study_community_post('teacher',teacher,gen_random_uuid(),post_id,null,null,'Half the base times the height.',null,null,null,null,null,false);
  rev := (result->>'revisionId')::uuid; comment_id := (result->>'itemId')::uuid;
  assert result->>'status' = 'checking';
  assert jsonb_array_length(public.study_community_read('student',student,'thread',post_id)->'rows') = 0;
  assert jsonb_array_length(public.study_community_read_rich('teacher',moderator,'queue',null,0)->'rows') = 0;
  claim := (public.study_community_claim(rev)->>'claimId')::uuid;
  assert public.study_community_finish_review(rev,claim,'pass',false) = 'done';
  assert jsonb_array_length(public.study_community_read('student',student,'thread',post_id)->'rows') = 1;
  assert public.study_community_read_rich('student',student,'thread',post_id,0)#>>'{rows,0,displayName}' = 'Synthetic educator';
  assert jsonb_array_length(public.study_community_read_rich('teacher',moderator,'queue',null,0)->'rows') = 0;

  update study_community.members set next_submission_at = clock_timestamp() where id = member_id;
  result := public.study_community_post('student',student,gen_random_uuid(),comment_id,null,null,'Synthetic flagged reply.',null,null,null,null,null,false);
  rev := (result->>'revisionId')::uuid; reply_id := (result->>'itemId')::uuid;
  claim := (public.study_community_claim(rev)->>'claimId')::uuid;
  assert public.study_community_finish_review(rev,claim,'bullying',false) = 'done';
  assert public.study_community_read_rich('student',student,'queue',null,0)->>'error' = 'forbidden';
  assert public.study_community_read_rich('teacher',teacher,'queue',null,0)->>'error' = 'forbidden';
  assert public.study_community_read_rich('teacher',moderator,'queue',null,0)#>>'{rows,0,revisionId}' = rev::text;
  assert public.study_community_read_rich('teacher',moderator,'queue',null,0)#>>'{rows,0,displayName}' = 'Updated synthetic student';
  assert public.study_community_decide_review('teacher',teacher,rev,'approve')->>'error' = 'forbidden';
  assert public.study_community_decide_review('teacher',moderator,rev,'approve')->>'ok' = 'true';
  assert public.study_community_decide_review('teacher',moderator,rev,'approve')->>'error' = 'stale';
  assert public.study_community_read('student',other_student,'replies',comment_id)#>>'{rows,0,id}' = reply_id::text;
  assert public.study_community_read_rich('student',other_student,'replies',comment_id,0)#>>'{rows,0,displayName}' = 'Updated synthetic student';
  assert public.study_community_interact('student',other_student,comment_id,'report','other')->>'ok' = 'true';
  assert public.study_community_read_rich('student',other_student,'reports',null,0)->>'error' = 'forbidden';
  assert public.study_community_read_rich('teacher',moderator,'reports',null,0)#>>'{rows,0,displayName}' = 'Synthetic educator';

  result := public.study_community_post('teacher',moderator,gen_random_uuid(),null,null,'Synthetic flagged post','Should not be public.','Math','Question',null,null,null,false);
  rev := (result->>'revisionId')::uuid; filtered_id := (result->>'itemId')::uuid;
  claim := (public.study_community_claim(rev)->>'claimId')::uuid;
  assert public.study_community_finish_review(rev,claim,'unsafe',false) = 'done';
  assert public.study_community_decide_review('teacher',moderator,rev,'approve')->>'error' = 'forbidden';
  assert public.study_community_read('student',student,'thread',filtered_id)->>'error' = 'not_found';
  assert public.study_community_delete_post('teacher',moderator,filtered_id)->>'ok' = 'true';
  assert not exists(select 1 from study_community.jobs where revision_id = rev);

  assert public.study_community_draft('student',other_student,comment_id,'{"body":"A draft response"}') ->> 'ok' = 'true';
  assert public.study_community_delete_post('teacher',teacher,post_id)->>'ok' = 'true';
  assert not exists(select 1 from study_community.items where id in (post_id,comment_id,reply_id));
  assert not exists(select 1 from study_community.revisions where item_id in (post_id,comment_id,reply_id));
  assert not exists(select 1 from study_community.notices where item_id = post_id);
  assert not exists(select 1 from study_community.drafts where context_id = comment_id);
  assert public.study_community_read('student',student,'replies',comment_id)->>'error' = 'not_found';
  set constraints all immediate;
end;
$$;

rollback;
