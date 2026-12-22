begin;

do $$
declare
  teacher uuid := gen_random_uuid(); student uuid := gen_random_uuid(); inactive uuid := gen_random_uuid();
  moderator uuid := gen_random_uuid(); blocked uuid := gen_random_uuid(); guest uuid := gen_random_uuid();
  request uuid := gen_random_uuid(); result jsonb; post uuid; revision uuid; comment_id uuid; notice uuid; report_id uuid;
  document jsonb := '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Find the area"}]}]}';
begin
  insert into auth.users (id,is_anonymous) values (teacher,false),(moderator,false),(blocked,false),(guest,true);
  insert into public.students(id,owner_id,full_name,student_id,password_hash,class_level,is_active) values
    (student,teacher,'Synthetic student','circle-test-active','unused',8,true),(inactive,teacher,'Synthetic inactive','circle-test-disabled','unused',8,false);
  insert into study_community.members(teacher_id,role,moderator,enabled) values (moderator,'teacher',true,true),(blocked,'teacher',false,false);

  assert not has_function_privilege('anon','public.study_community_join(text,uuid)','execute');
  assert not has_function_privilege('authenticated','public.study_community_post(text,uuid,uuid,uuid,uuid,text,text,text,text,jsonb,text,text,boolean)','execute');
  assert not has_function_privilege('service_role','public.study_community_finish(uuid,uuid,text)','execute');
  assert not has_function_privilege('service_role','public.study_community_review(text,uuid,uuid,uuid,text,text)','execute');
  assert public.study_community_join('student',inactive)->>'error' = 'forbidden';
  assert public.study_community_join('teacher',blocked)->>'error' = 'forbidden';
  assert public.study_community_join('teacher',guest)->>'error' = 'forbidden';
  assert public.study_community_join('teacher',student)->>'error' = 'forbidden';
  assert public.study_community_join('teacher',teacher)->>'moderator' = 'false';
  assert public.study_community_join('student',student)->>'role' = 'student';
  assert public.study_community_reserve_idea('student',student)->>'error' = 'forbidden';
  assert public.study_community_reserve_idea('teacher',teacher)->>'ok' = 'true';
  assert public.study_community_reserve_idea('teacher',teacher)->>'error' = 'cooldown';

  result := public.study_community_post('teacher',teacher,request,null,null,'Geometry','Find the area','Math','Question',document,'AQID','A rectangle',false);
  post := (result->>'itemId')::uuid; revision := (result->>'revisionId')::uuid;
  assert post is not null and revision is not null;
  assert public.study_community_read_rich('student',student,'thread',post,0)#>>'{target,title}' = 'Geometry';
  assert public.study_community_image('student',student,revision)->>'data' = 'AQID';
  assert public.study_community_post('teacher',teacher,request,null,null,'Geometry','Find the area','Math','Question',document,'AQID','A rectangle',false) = result;
  assert (select count(*) from study_community.notices where item_id = post) = 1;
  assert not exists(select 1 from study_community.jobs where revision_id = revision and not finished);
  notice := (public.study_community_read('student',student,'notices')#>>'{rows,0,id}')::uuid;
  assert notice is not null;
  assert public.study_community_receipt('student',student,notice)->>'ok' = 'true';
  assert public.study_community_read('student',student,'unread')->>'unread' = '0';

  assert public.study_community_interact('student',student,post,'like')->>'ok' = 'true';
  assert public.study_community_read('student',student,'thread',post)#>>'{target,likes}' = '1';
  result := public.study_community_post('student',student,gen_random_uuid(),post,null,null,'Use length times width.',null,null,null,null,null,false);
  comment_id := (result->>'itemId')::uuid;
  assert comment_id is not null and exists(select 1 from study_community.visible where id = comment_id);
  assert public.study_community_post('student',student,gen_random_uuid(),post,null,null,'Another comment.',null,null,null,null,null,false)->>'error' = 'cooldown';
  assert public.study_community_post('student',inactive,gen_random_uuid(),post,null,null,'Unavailable author',null,null,null,null,null,false)->>'error' = 'forbidden';
  update study_community.members set next_submission_at = now() where teacher_id = teacher;
  assert public.study_community_post('teacher',teacher,gen_random_uuid(),comment_id,null,null,'Exactly.',null,null,null,null,null,false) ? 'itemId';
  assert public.study_community_read('student',student,'replies',comment_id)#>>'{rows,0,body}' = 'Exactly.';

  assert public.study_community_interact('student',student,post,'report','privacy')->>'ok' = 'true';
  select id into report_id from study_community.reports where revision_id = revision;
  assert public.study_community_handle_report('teacher',teacher,revision,report_id,'remove')->>'error' = 'forbidden';
  assert public.study_community_handle_report('teacher',moderator,revision,null,'approve')->>'error' = 'invalid';
  assert public.study_community_handle_report('teacher',moderator,revision,report_id,'remove')->>'ok' = 'true';
  assert public.study_community_read('student',student,'thread',post)->>'error' = 'not_found';
  assert public.study_community_read('student',student,'replies',comment_id)->>'error' = 'not_found';
  assert public.study_community_image('student',student,revision)->>'error' = 'not_found';
end;
$$;

rollback;
