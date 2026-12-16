begin;
create unique index storybook_one_prose_per_book on public.storybook_requests (book_id) where kind='draft' and payload->>'draftVersion'='3';

create function public.storybook_begin_prose(p_book uuid,p_student uuid,p_run uuid,p_request uuid,p_input jsonb)
returns text language plpgsql set search_path='' as $$
declare job public.storybook_requests%rowtype;
declare balance jsonb;
declare saved text;
declare payload jsonb;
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
 payload := case when p_input is null then job.payload else pg_catalog.jsonb_build_object('draftVersion',3,'input',p_input) end;
 permitted := true;
 if saved='' and not (job.state is not distinct from 'processing' and job.credit_day is not distinct from current_day) then
   balance := public.storybook_credit_balance(p_student);
   permitted := (balance->>'textUsed')::int < (balance->>'textLimit')::int;
 end if;
 if job.id is null then
   insert into public.storybook_requests(id,book_id,student_id,kind,payload,state,result,credit_day)
   values(p_run,p_book,p_student,'draft',payload,case when permitted then 'processing' else 'failed' end,pg_catalog.jsonb_build_object('text','','run',p_run,'complete',false,'reason',case when permitted then null else 'credits' end),current_day);
 else
   update public.storybook_requests set state=case when permitted then 'processing' else 'failed' end,
     payload=storybook_begin_prose.payload, updated_at=now(), credit_day=case when saved='' then current_day else job.credit_day end,
     result=pg_catalog.jsonb_build_object('text',saved,'run',p_run,'complete',false,'reason',case when permitted then null else 'credits' end)
   where id=job.id;
 end if;
 return case when permitted then 'started' else 'limit' end;
end;
$$;

create function public.storybook_save_prose(p_request uuid,p_book uuid,p_student uuid,p_run uuid,p_text text,p_state text,p_complete boolean,p_reason text)
returns boolean language plpgsql set search_path='' as $$
begin
 if p_state not in ('processing','done','failed') or p_text is null or char_length(p_text)>32000
   or (p_complete and (p_state<>'done' or p_text=''))
   or (p_state='failed' and p_text<>'') or (p_state='done' and p_text='') then return false; end if;
 update public.storybook_requests r set state=p_state, updated_at=now(), result=pg_catalog.jsonb_build_object('text',p_text,'run',p_run,'complete',p_complete,'reason',p_reason)
 where r.id=p_request and r.book_id=p_book and r.student_id=p_student and r.kind='draft' and r.payload->>'draftVersion'='3'
 and r.state='processing' and r.result->>'run'=p_run::text
 and left(p_text,char_length(r.result->>'text'))=r.result->>'text'
 and exists(select 1 from public.students s where s.id=p_student and s.is_active);
 return found;
end;
$$;

create function public.storybook_add_prose(p_request uuid,p_book uuid,p_student uuid,p_revision integer,p_pages jsonb)
returns text language plpgsql set search_path='' as $$
declare job public.storybook_requests%rowtype;
declare book public.storybook_books%rowtype;
begin
 select r.* into job from public.storybook_requests r where r.id=p_request and r.book_id=p_book and r.student_id=p_student and r.kind='draft' and r.payload->>'draftVersion'='3' and r.state='done' and r.result->>'complete'='true' for update;
 if not found then return 'missing'; end if;
 select b.* into book from public.storybook_books b join public.students s on s.id=b.student_id where b.id=p_book and s.id=p_student and s.is_active and b.mode='guided' for update of b;
 if not found then return 'missing'; end if;
 if job.result->>'added'='true' then return 'added'; end if;
 if book.revision<>p_revision then return 'version'; end if;
 if jsonb_typeof(p_pages) is distinct from 'array' then return 'room'; end if;
 if jsonb_array_length(p_pages)<1 or jsonb_array_length(book.pages)+jsonb_array_length(p_pages)>12 then return 'room'; end if;
 update public.storybook_books set pages=book.pages||p_pages,revision=book.revision+1,updated_at=now() where id=p_book;
 update public.storybook_requests set result=job.result||'{"added":true}'::jsonb,updated_at=now() where id=p_request;
 return 'added';
end;
$$;
revoke all on function public.storybook_begin_prose(uuid,uuid,uuid,uuid,jsonb),public.storybook_save_prose(uuid,uuid,uuid,uuid,text,text,boolean,text),public.storybook_add_prose(uuid,uuid,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.storybook_begin_prose(uuid,uuid,uuid,uuid,jsonb),public.storybook_save_prose(uuid,uuid,uuid,uuid,text,text,boolean,text),public.storybook_add_prose(uuid,uuid,uuid,integer,jsonb) to service_role;
commit;
