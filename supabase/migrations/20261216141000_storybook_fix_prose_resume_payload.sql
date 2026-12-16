begin;
create or replace function public.storybook_begin_prose(p_book uuid,p_student uuid,p_run uuid,p_request uuid,p_input jsonb)
returns text language plpgsql set search_path='' as $$
declare job public.storybook_requests%rowtype;
declare balance jsonb;
declare saved text;
declare next_payload jsonb;
declare permitted boolean;
declare current_day date := (now() at time zone 'Asia/Kolkata')::date;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text,192));
 if not exists(select 1 from public.storybook_books b join public.students s on s.id=b.student_id where b.id=p_book and s.id=p_student and s.is_active and b.mode='guided') then return 'missing'; end if;
 select r.* into job from public.storybook_requests r where r.book_id=p_book and r.student_id=p_student and r.kind='draft' and r.payload->>'draftVersion'='3' for update;
 if p_request is not null and job.id is distinct from p_request then return 'missing'; end if;
 if p_input is null and job.id is null then return 'missing'; end if;
 if job.state='processing' and job.updated_at > now()-interval '150 seconds' then return 'busy'; end if;
 if job.result->>'complete'='true' then return 'complete'; end if;
 saved := coalesce(job.result->>'text','');
 if p_input is not null and saved<>'' then return 'resume'; end if;
 if p_input is null and job.result->>'reason'='safety' then return 'blocked'; end if;
 next_payload := case when p_input is null then job.payload else pg_catalog.jsonb_build_object('draftVersion',3,'input',p_input) end;
 permitted := true;
 if saved='' and not (job.state is not distinct from 'processing' and job.credit_day is not distinct from current_day) then
   balance := public.storybook_credit_balance(p_student);
   permitted := (balance->>'textUsed')::int < (balance->>'textLimit')::int;
 end if;
 if job.id is null then
   insert into public.storybook_requests(id,book_id,student_id,kind,payload,state,result,credit_day)
   values(p_run,p_book,p_student,'draft',next_payload,case when permitted then 'processing' else 'failed' end,pg_catalog.jsonb_build_object('text','','run',p_run,'complete',false,'reason',case when permitted then null else 'credits' end),current_day);
 else
   update public.storybook_requests set state=case when permitted then 'processing' else 'failed' end,
     payload=next_payload, updated_at=now(), credit_day=case when saved='' then current_day else job.credit_day end,
     result=pg_catalog.jsonb_build_object('text',saved,'run',p_run,'complete',false,'reason',case when permitted then null else 'credits' end)
   where id=job.id;
 end if;
 return case when permitted then 'started' else 'limit' end;
end;
$$;
commit;
