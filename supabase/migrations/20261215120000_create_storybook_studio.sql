begin;
create table public.storybook_books (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  mode text not null check (mode in ('manual','guided')),
  pages jsonb not null default '[]' check (jsonb_typeof(pages) = 'array' and jsonb_array_length(pages) <= 24),
  storyboard jsonb,
  brief_id uuid,
  approved_brief_id uuid,
  cover jsonb,
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  published jsonb,
  published_id uuid,
  published_at timestamptz,
  published_roster uuid,
  hidden boolean not null default false
);
create index storybook_owner_idx on public.storybook_books (student_id, updated_at desc);
create index storybook_library_idx on public.storybook_books (published_roster, published_at desc, id) where published is not null and not hidden;

create table public.storybook_requests (
  id uuid primary key,
  book_id uuid not null references public.storybook_books(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  credit_day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  kind text not null check (kind in ('storyboard','edit','draft','image')),
  payload jsonb not null,
  state text not null default 'queued' check (state in ('queued','processing','done','failed','uncertain')),
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index storybook_credit_idx on public.storybook_requests (student_id, credit_day, kind) where state <> 'failed';
create unique index storybook_draft_once on public.storybook_requests (book_id, (payload->>'briefId')) where kind = 'draft' and state <> 'failed';
create table public.storybook_chunks (
  request_id uuid not null references public.storybook_requests(id) on delete cascade,
  chunk integer not null check (chunk between 0 and 5),
  state text not null default 'processing' check (state in ('processing','done','failed','uncertain')),
  result jsonb,
  primary key (request_id, chunk)
);
create table public.storybook_likes (
  book_id uuid not null references public.storybook_books(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  primary key (book_id, student_id)
);
create table public.storybook_reports (
  book_id uuid not null references public.storybook_books(id) on delete cascade,
  publication_id uuid not null,
  student_id uuid not null references public.students(id) on delete cascade,
  roster_id uuid not null,
  reason text not null check (reason in ('safety','personal_information','other')),
  created_at timestamptz not null default now(),
  primary key (book_id, publication_id, student_id)
);
create index storybook_reports_roster_idx on public.storybook_reports (roster_id, created_at desc);

alter table public.storybook_books enable row level security;
alter table public.storybook_requests enable row level security;
alter table public.storybook_chunks enable row level security;
alter table public.storybook_likes enable row level security;
alter table public.storybook_reports enable row level security;
revoke all on public.storybook_books, public.storybook_requests, public.storybook_chunks, public.storybook_likes, public.storybook_reports from public, anon, authenticated;
grant select, insert, update, delete on public.storybook_books, public.storybook_requests, public.storybook_chunks, public.storybook_likes, public.storybook_reports to service_role;

create function public.storybook_reserve(p_id uuid, p_book uuid, p_student uuid, p_kind text, p_payload jsonb)
returns text language plpgsql set search_path = '' as $$
declare existing public.storybook_requests%rowtype;
declare today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student::text, 192));
  if not exists (select 1 from public.storybook_books b join public.students s on s.id = b.student_id where b.id=p_book and s.id=p_student and s.is_active) then return 'missing'; end if;
  select * into existing from public.storybook_requests where id=p_id;
  if found then
    if existing.book_id=p_book and existing.student_id=p_student and existing.kind=p_kind and existing.payload=p_payload then return 'existing'; end if;
    return 'conflict';
  end if;
  if p_kind='draft' and exists (select 1 from public.storybook_requests where book_id=p_book and kind='draft' and state<>'failed' and payload->>'briefId'=p_payload->>'briefId') then return 'conflict'; end if;
  if (select count(*) from public.storybook_requests where student_id=p_student and credit_day=today and (kind='image')=(p_kind='image') and state<>'failed') >= (case when p_kind='image' then 10 else 15 end) then return 'limit'; end if;
  insert into public.storybook_requests (id,book_id,student_id,kind,payload,credit_day) values (p_id,p_book,p_student,p_kind,p_payload,today);
  return 'reserved';
end;
$$;
revoke all on function public.storybook_reserve(uuid,uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.storybook_reserve(uuid,uuid,uuid,text,jsonb) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('storybook-private','storybook-private',false,5000000,array['image/png','image/jpeg']);
commit;
