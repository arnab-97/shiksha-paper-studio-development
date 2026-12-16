begin;

create function public.storybook_retry_draft(p_request uuid,p_book uuid,p_student uuid,p_attempt integer,p_retry_uncertain boolean)
returns text language plpgsql set search_path = '' as $$
declare job public.storybook_requests%rowtype;
declare current_attempt integer;
declare balance jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text,192));
 select r.* into job from public.storybook_requests r join public.storybook_books b on b.id=r.book_id and b.student_id=r.student_id join public.students s on s.id=r.student_id where r.id=p_request and r.book_id=p_book and r.student_id=p_student and s.is_active and r.kind='draft' and r.payload->>'draftVersion'='2' and b.approved_brief_id::text=r.payload->>'briefId' and b.brief_id=b.approved_brief_id for update of r;
 if not found then return 'missing'; end if;
 current_attempt := coalesce((job.result->>'attempt')::int,0);
 if job.state='queued' and current_attempt in (p_attempt,p_attempt+1) then return 'queued'; end if;
 if current_attempt is distinct from p_attempt or current_attempt>=5 then return 'conflict'; end if;
 if job.state='uncertain' then
   if p_retry_uncertain is distinct from true then return 'conflict'; end if;
 elsif job.state not in ('failed','done') or job.result->>'resume' is distinct from 'true' then return 'conflict';
 end if;
 if exists (select 1 from public.storybook_draft_pages where request_id=p_request and state='blocked') then return 'conflict'; end if;
 if (select count(*) from public.storybook_draft_pages where request_id=p_request and state='ready') >= jsonb_array_length(job.payload->'brief'->'scenes') then return 'conflict'; end if;
 if coalesce((job.result->>'retryAt')::timestamptz,now())>now() then return 'wait'; end if;
 if job.state='failed' then
   balance := public.storybook_credit_balance(p_student);
   if (balance->>'textUsed')::int >= (balance->>'textLimit')::int then return 'limit'; end if;
 end if;
 if job.state='uncertain' then
   update public.storybook_draft_pages set state='retry' where request_id=p_request and state='calling' and not attached;
 end if;
 update public.storybook_requests set
   state='queued',updated_at=now(),credit_day=case when job.state='failed' then (now() at time zone 'Asia/Kolkata')::date else job.credit_day end,
   result=coalesce(job.result,'{}'::jsonb) || pg_catalog.jsonb_build_object('attempt',current_attempt+1,'resume',false,'uncertain',false,'message',null,'retryAt',null)
 where id=p_request;
 return 'queued';
end;
$$;

create function public.storybook_write_checkpoint(p_request uuid,p_book uuid,p_student uuid,p_attempt integer,p_indices smallint[],p_expected text,p_state text,p_result jsonb)
returns boolean language plpgsql set search_path = '' as $$
begin
 perform 1 from public.storybook_requests r join public.storybook_books b on b.id=r.book_id and b.student_id=r.student_id join public.students s on s.id=r.student_id
 where r.id=p_request and r.book_id=p_book and r.student_id=p_student and s.is_active and r.kind='draft' and r.payload->>'draftVersion'='2' and r.state='processing' and coalesce((r.result->>'attempt')::int,0)=p_attempt and b.approved_brief_id::text=r.payload->>'briefId' and b.brief_id=b.approved_brief_id for update of r;
 if not found then return false; end if;
 if p_expected is null and p_state='calling' and cardinality(p_indices) between 1 and 2 then
   if exists (select 1 from public.storybook_draft_pages where request_id=p_request and page_index=any(p_indices)) then return false; end if;
   insert into public.storybook_draft_pages(request_id,page_index,state) select p_request,i,'calling' from unnest(p_indices) i;
   return true;
 end if;
 if cardinality(p_indices) is distinct from 1 or not (
   (p_expected in ('repair','retry') and p_state='calling') or
   (p_expected='calling' and p_state in ('repair','retry','candidate','blocked')) or
   (p_expected='candidate' and p_state in ('ready','blocked'))
 ) then return false; end if;
 update public.storybook_draft_pages set state=p_state,result=p_result where request_id=p_request and page_index=p_indices[1] and state=p_expected and not attached;
 return found;
end;
$$;

revoke all on function public.storybook_retry_draft(uuid,uuid,uuid,integer,boolean),public.storybook_write_checkpoint(uuid,uuid,uuid,integer,smallint[],text,text,jsonb) from public,anon,authenticated;
grant execute on function public.storybook_retry_draft(uuid,uuid,uuid,integer,boolean),public.storybook_write_checkpoint(uuid,uuid,uuid,integer,smallint[],text,text,jsonb) to service_role;
commit;
