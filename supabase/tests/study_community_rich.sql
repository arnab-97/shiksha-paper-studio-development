begin;

do $$
declare
  teacher uuid := gen_random_uuid(); moderator uuid := gen_random_uuid();
  student uuid := gen_random_uuid(); peer uuid := gen_random_uuid();
  request uuid := gen_random_uuid(); item uuid; revision uuid; edited uuid;
  result jsonb; claim jsonb; document jsonb := '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Find the area","marks":[{"type":"bold"}]}]}]}';
begin
  insert into auth.users(id) values (teacher),(moderator);
  insert into public.students(id,owner_id,full_name,student_id,password_hash,class_level,is_active) values
    (student,teacher,'Synthetic author','rich-student','unused',8,true),(peer,teacher,'Synthetic peer','rich-peer','unused',8,true);
  insert into study_community.members(student_id,role) values (student,'student'),(peer,'student');
  insert into study_community.members(teacher_id,role,moderator) values (teacher,'teacher',false),(moderator,'teacher',true);
  assert not has_function_privilege('authenticated','public.study_community_image(text,uuid,uuid)','execute');
  assert not has_function_privilege('anon','public.study_community_screen_payload(uuid,uuid,boolean)','execute');
  assert not has_table_privilege('authenticated','study_community.presentation','select');
  result := public.study_community_submit_rich('student',student,request,null,null,'Area','Find the area','Math','Question',document,'AQID','A rectangle',false);
  item := (result->>'itemId')::uuid; revision := (result->>'revisionId')::uuid;
  assert revision is not null;
  assert public.study_community_submit_rich('student',student,request,null,null,'Area','Find the area','Math','Question',document,'BAUG','Changed',false) = result;
  assert public.study_community_image('student',student,revision)->>'data' = 'AQID';
  assert public.study_community_image('student',peer,revision)->>'error' = 'not_found';
  assert public.study_community_image('teacher',moderator,revision)->>'error' = 'not_found';
  assert public.study_community_read_rich('student',peer,'feed',null,0)->'rows' = '[]';
  assert public.study_community_read_rich('student',student,'mine',null,0)#>'{rows,0,document}' = document;
  claim := public.study_community_claim(revision);
  assert public.study_community_screen_payload(revision,gen_random_uuid(),true) is null;
  assert public.study_community_screen_payload(revision,(claim->>'claimId')::uuid,false)->>'image' is null;
  assert public.study_community_screen_payload(revision,(claim->>'claimId')::uuid,true)->>'image' = 'AQID';
  perform public.study_community_finish(revision,(claim->>'claimId')::uuid,'uncertain');
  assert public.study_community_image('teacher',moderator,revision)->>'data' = 'AQID';
  assert public.study_community_image('teacher',teacher,revision)->>'error' = 'not_found';
  assert public.study_community_read_rich('teacher',moderator,'queue',null,0)#>>'{rows,0,image,alt}' = 'A rectangle';
  update study_community.members set next_submission_at = now() where student_id = student;
  result := public.study_community_submit_rich('student',student,gen_random_uuid(),null,item,'Area','Find the area','Math','Question',document,null,null,true);
  edited := (result->>'revisionId')::uuid;
  assert public.study_community_image('student',student,revision)->>'error' = 'not_found';
  assert public.study_community_image('student',student,edited)->>'data' = 'AQID';
  claim := public.study_community_claim(edited);
  perform public.study_community_finish(edited,(claim->>'claimId')::uuid,'pass');
  assert public.study_community_read_rich('student',peer,'thread',item,0)#>>'{target,image,alt}' = 'A rectangle';
  assert public.study_community_image('student',peer,edited)->>'data' = 'AQID';
  assert public.study_community_image('student',gen_random_uuid(),edited)->>'error' = 'forbidden';
  perform public.study_community_interact('student',peer,item,'report','privacy');
  perform public.study_community_review('teacher',moderator,edited,(select id from study_community.reports where revision_id = edited),'remove',null);
  assert public.study_community_image('student',peer,edited)->>'error' = 'not_found';
  update study_community.revisions set body = null where id = edited;
  assert not exists(select 1 from study_community.presentation where revision_id = edited);

  result := public.study_community_submit_rich('teacher',teacher,gen_random_uuid(),null,null,'Diagram','Find the area','Math','Question',null,'AQID','A rectangle',false);
  revision := (result->>'revisionId')::uuid;
  claim := public.study_community_claim(revision);
  assert public.study_community_screen_payload(revision,(claim->>'claimId')::uuid,true)->>'role' = 'teacher';
  assert public.study_community_screen_payload(revision,(claim->>'claimId')::uuid,true)->>'image' is null;
end;
$$;

rollback;
