begin;

create table public.storybook_deleted_credits (
  student_id uuid not null references public.students(id) on delete cascade,
  credit_day date not null,
  kind text not null check (kind in ('text', 'image')),
  used integer not null check (used > 0),
  primary key (student_id, credit_day, kind)
);
alter table public.storybook_deleted_credits enable row level security;
revoke all on public.storybook_deleted_credits from public, anon, authenticated;
grant select, insert, update, delete on public.storybook_deleted_credits to service_role;

create or replace function public.storybook_credit_balance(p_student uuid) returns jsonb
language sql stable set search_path = '' as $$
  with totals as (
    select case when kind = 'image' then 'image' else 'text' end as kind, count(*) as used
    from public.storybook_requests
    where student_id = p_student and credit_day = (now() at time zone 'Asia/Kolkata')::date and state <> 'failed'
    group by 1
    union all
    select kind, used from public.storybook_deleted_credits
    where student_id = p_student and credit_day = (now() at time zone 'Asia/Kolkata')::date
  )
  select jsonb_build_object('textLimit', coalesce(o.text_limit, 15), 'imageLimit', coalesce(o.image_limit, 10),
    'overridden', o.student_id is not null, 'textUsed', coalesce((select sum(used) from totals where kind = 'text'), 0),
    'imageUsed', coalesce((select sum(used) from totals where kind = 'image'), 0))
  from (select p_student as id) s left join public.storybook_credit_overrides o on o.student_id = s.id;
$$;

create function public.storybook_delete_content(p_book uuid, p_student uuid, p_asset uuid default null) returns jsonb
language plpgsql set search_path = '' as $$
declare
  book public.storybook_books;
  image_ids uuid[];
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_student::text, 192));
  select b.* into book from public.storybook_books b join public.students s on s.id = b.student_id
    where b.id = p_book and b.student_id = p_student and s.is_active for update of b;
  if not found then return jsonb_build_object('status', 'missing'); end if;
  if p_asset is not null then
    perform 1 from public.storybook_requests r where r.id = p_asset and r.book_id = p_book and r.student_id = p_student
      and r.kind = 'image' and r.state = 'done' and r.result->>'asset' = p_asset::text for update;
    if not found then return jsonb_build_object('status', 'missing'); end if;
    if book.published_id is not null and (book.published->'cover'->>'id' = p_asset::text or exists (
      select 1 from jsonb_array_elements(book.published->'pages') as page where page->'art'->>'id' = p_asset::text
    )) then return jsonb_build_object('status', 'published'); end if;
    update public.storybook_books set
      cover = case when cover->>'id' = p_asset::text then null else cover end,
      pages = (select coalesce(jsonb_agg(case when page->'art'->>'id' = p_asset::text then jsonb_set(page, '{art}', 'null') else page end order by position), '[]')
               from jsonb_array_elements(book.pages) with ordinality as p(page, position)),
      revision = revision + 1, updated_at = now()
      where id = p_book and student_id = p_student;
    update public.storybook_requests set payload = '{}', result = null, updated_at = now()
      where id = p_asset and book_id = p_book and student_id = p_student;
    return jsonb_build_object('status', 'deleted', 'images', array[p_asset]);
  end if;

  perform 1 from public.storybook_requests where book_id = p_book and student_id = p_student order by id for update;
  delete from public.storybook_deleted_credits where student_id = p_student and credit_day < today;
  insert into public.storybook_deleted_credits as credits (student_id, credit_day, kind, used)
    select p_student, credit_day, case when kind = 'image' then 'image' else 'text' end, count(*)::int
    from public.storybook_requests where book_id = p_book and student_id = p_student and credit_day = today and state in ('done', 'processing', 'uncertain')
    group by credit_day, 3
  on conflict (student_id, credit_day, kind) do update set used = credits.used + excluded.used;
  select array_agg(id) into image_ids from public.storybook_requests where book_id = p_book and student_id = p_student and kind = 'image';
  delete from public.storybook_books where id = p_book and student_id = p_student;
  return jsonb_build_object('status', 'deleted', 'images', coalesce(image_ids, array[]::uuid[]));
end;
$$;
revoke all on function public.storybook_delete_content(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.storybook_delete_content(uuid, uuid, uuid) to service_role;

create function public.study_community_recover_reviews(p_role text, p_account uuid, p_queue boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  member study_community.members := study_community.actor(p_role, p_account);
  candidate uuid;
  lease uuid;
  recovered integer := 0;
begin
  if member.id is null or (p_queue and (member.role <> 'teacher' or not member.moderator)) then return 0; end if;
  for candidate in
    select r.id from study_community.jobs j join study_community.revisions r on r.id = j.revision_id
    where not j.finished and r.status = 'checking' and (p_queue or r.author_id = member.id)
      and r.created_at <= clock_timestamp() - interval '2 minutes'
      and j.available_at <= clock_timestamp() and j.dispatch_after <= clock_timestamp()
    order by r.created_at, r.id limit 5
  loop
    lease := (public.study_community_claim(candidate)->>'claimId')::uuid;
    if lease is not null then
      perform public.study_community_finish_review(candidate, lease, 'manual_only', false);
      recovered := recovered + 1;
    end if;
  end loop;
  return recovered;
end;
$$;
revoke all on function public.study_community_recover_reviews(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.study_community_recover_reviews(text, uuid, boolean) to service_role;

commit;
