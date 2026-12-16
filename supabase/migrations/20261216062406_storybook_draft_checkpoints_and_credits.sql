begin;
create table public.storybook_credit_overrides (
 student_id uuid primary key references public.students(id) on delete cascade,
 text_limit integer not null check (text_limit between 0 and 100),
 image_limit integer not null check (image_limit between 0 and 100)
);
create table public.storybook_draft_pages (
 request_id uuid not null references public.storybook_requests(id) on delete cascade,
 page_index smallint not null check (page_index between 0 and 11),
 state text not null check (state in ('calling','repair','retry','candidate','ready','blocked')),
 result jsonb,
 attached boolean not null default false,
 primary key (request_id,page_index)
);
alter table public.storybook_credit_overrides enable row level security;
alter table public.storybook_draft_pages enable row level security;
revoke all on public.storybook_credit_overrides, public.storybook_draft_pages from public,anon,authenticated;
grant select,insert,update,delete on public.storybook_credit_overrides, public.storybook_draft_pages to service_role;
alter table public.storybook_books add column typography text not null default 'classic' check (typography in ('classic','easy'));
alter table public.storybook_books add constraint storybook_book_max_pages check (jsonb_array_length(pages)<=12), add constraint storybook_snapshot_max_pages check (published is null or (coalesce(jsonb_typeof(published->'pages')='array',false) and jsonb_array_length(published->'pages') between 1 and 12));

create function public.storybook_credit_balance(p_student uuid) returns jsonb language sql stable set search_path = '' as $$
 select pg_catalog.jsonb_build_object('textLimit',coalesce(o.text_limit,15),'imageLimit',coalesce(o.image_limit,10),'overridden',o.student_id is not null,'textUsed',count(r.id) filter(where r.kind<>'image'),'imageUsed',count(r.id) filter(where r.kind='image'))
 from (select p_student as id) s left join public.storybook_credit_overrides o on o.student_id=s.id
 left join public.storybook_requests r on r.student_id=s.id and r.credit_day=(now() at time zone 'Asia/Kolkata')::date and r.state<>'failed'
 group by o.student_id,o.text_limit,o.image_limit;
$$;
create function public.storybook_roster_credits(p_owner uuid) returns table(student_id uuid, credits jsonb) language sql stable set search_path = '' as $$
 select s.id,public.storybook_credit_balance(s.id) from public.students s where s.owner_id=p_owner;
$$;
create function public.storybook_set_credits(p_owner uuid,p_student uuid,p_text integer,p_image integer) returns jsonb language plpgsql set search_path = '' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text,192));
 perform 1 from public.students where id=p_student and owner_id=p_owner for update;
 if not found then return null; end if;
 if p_text is null and p_image is null then
   delete from public.storybook_credit_overrides where student_id=p_student;
 elsif p_text between 0 and 100 and p_image between 0 and 100 then
   insert into public.storybook_credit_overrides values (p_student,p_text,p_image) on conflict(student_id) do update set text_limit=excluded.text_limit,image_limit=excluded.image_limit;
 else raise exception 'Invalid Storybook credit limits';
 end if;
 return public.storybook_credit_balance(p_student);
end;
$$;
create or replace function public.storybook_reserve(p_id uuid,p_book uuid,p_student uuid,p_kind text,p_payload jsonb) returns text language plpgsql set search_path = '' as $$
declare existing public.storybook_requests%rowtype;
declare today date;
declare balance jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text,192));
 today := (now() at time zone 'Asia/Kolkata')::date;
 if not exists (select 1 from public.storybook_books b join public.students s on s.id=b.student_id where b.id=p_book and s.id=p_student and s.is_active) then return 'missing'; end if;
 select * into existing from public.storybook_requests where id=p_id;
 if found then
   if existing.book_id=p_book and existing.student_id=p_student and existing.kind=p_kind and existing.payload=p_payload then return 'existing'; end if;
   return 'conflict';
 end if;
 if p_kind='draft' and exists (select 1 from public.storybook_requests where book_id=p_book and kind='draft' and (state<>'failed' or payload->>'draftVersion'='2') and payload->>'briefId'=p_payload->>'briefId') then return 'conflict'; end if;
 balance := public.storybook_credit_balance(p_student);
 if (case when p_kind='image' then (balance->>'imageUsed')::int >= (balance->>'imageLimit')::int else (balance->>'textUsed')::int >= (balance->>'textLimit')::int end) then return 'limit'; end if;
 insert into public.storybook_requests (id,book_id,student_id,kind,payload,credit_day) values (p_id,p_book,p_student,p_kind,p_payload,today);
 return 'reserved';
end;
$$;

create function public.storybook_resume_draft(p_request uuid,p_book uuid,p_student uuid) returns text language plpgsql set search_path = '' as $$
declare job public.storybook_requests%rowtype;
declare balance jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text,192));
 select r.* into job from public.storybook_requests r join public.storybook_books b on b.id=r.book_id and b.student_id=r.student_id join public.students s on s.id=r.student_id where r.id=p_request and r.book_id=p_book and r.student_id=p_student and s.is_active and r.kind='draft' and r.payload->>'draftVersion'='2' and b.approved_brief_id::text=r.payload->>'briefId' and b.brief_id=b.approved_brief_id for update of r;
 if not found then return 'missing'; end if;
 if job.state='queued' then return 'queued'; end if;
 if job.state not in ('failed','done') or job.result->>'resume' is distinct from 'true' then return 'conflict'; end if;
 if coalesce((job.result->>'retryAt')::timestamptz,now())>now() then return 'wait'; end if;
 if job.state='failed' then
   balance := public.storybook_credit_balance(p_student);
   if (balance->>'textUsed')::int >= (balance->>'textLimit')::int then return 'limit'; end if;
 end if;
 update public.storybook_requests set
   state='queued',updated_at=now(),credit_day=case when job.state='failed' then (now() at time zone 'Asia/Kolkata')::date else job.credit_day end,
   result=job.result || pg_catalog.jsonb_build_object('attempt',coalesce((job.result->>'attempt')::int,0)+1,'resume',false,'message',null,'retryAt',null)
 where id=p_request;
 return 'queued';
end;
$$;

create function public.storybook_attach_draft(p_request uuid,p_book uuid,p_student uuid,p_review_revision integer default null) returns boolean language plpgsql set search_path = '' as $$
declare book public.storybook_books%rowtype;
declare approved text;
declare applied jsonb;
declare extras jsonb;
declare indices smallint[];
begin
 select b.* into book from public.storybook_books b join public.students s on s.id=b.student_id where b.id=p_book and b.student_id=p_student and s.is_active for update of b;
 if not found then return false; end if;
 select payload->>'briefId' into approved from public.storybook_requests where id=p_request and book_id=p_book and student_id=p_student and kind='draft' and payload->>'draftVersion'='2';
 if not found then return false; end if;
 if p_review_revision is null then
   if book.approved_brief_id::text is distinct from approved or book.brief_id is distinct from book.approved_brief_id then return false; end if;
   select coalesce(jsonb_agg(result->'page'->'id' order by page_index),'[]'::jsonb) into applied from public.storybook_draft_pages where request_id=p_request and attached;
   if applied is distinct from jsonb_path_query_array(book.pages,'$[*].id') then return false; end if;
 elsif book.revision<>p_review_revision then return false;
 end if;
 select coalesce(jsonb_agg(d.result->'page' order by d.page_index),'[]'::jsonb),array_agg(d.page_index) into extras,indices
 from public.storybook_draft_pages d where d.request_id=p_request and d.state='ready' and not d.attached
 and not exists (select 1 from generate_series(0,d.page_index-1) i where not exists (select 1 from public.storybook_draft_pages prior where prior.request_id=p_request and prior.page_index=i and prior.state='ready'));
 if indices is null then return true; end if;
 if jsonb_array_length(book.pages)+jsonb_array_length(extras)>12 then return false; end if;
 if (select coalesce(sum(char_length(fragment #>> '{}')),0) from jsonb_path_query(book.pages || extras,'$[*].doc.**.text') fragment)>32000 then return false; end if;
 update public.storybook_books set pages=book.pages || extras,revision=book.revision+1,updated_at=now() where id=p_book and revision=book.revision;
 update public.storybook_draft_pages set attached=true where request_id=p_request and page_index=any(indices);
 return true;
end;
$$;
revoke all on function public.storybook_credit_balance(uuid),public.storybook_roster_credits(uuid),public.storybook_set_credits(uuid,uuid,integer,integer),public.storybook_resume_draft(uuid,uuid,uuid),public.storybook_attach_draft(uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.storybook_credit_balance(uuid),public.storybook_roster_credits(uuid),public.storybook_set_credits(uuid,uuid,integer,integer),public.storybook_resume_draft(uuid,uuid,uuid),public.storybook_attach_draft(uuid,uuid,uuid,integer) to service_role;
commit;
