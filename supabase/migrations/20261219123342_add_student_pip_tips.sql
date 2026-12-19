begin;

create table public.student_pip_tips (
  student_id uuid primary key references public.students(id) on delete cascade,
  owner_id uuid not null,
  profile_key text,
  tips text[] not null default '{}',
  claim_id uuid not null,
  refresh_after timestamptz not null,
  usage_day date not null,
  generations smallint not null check (generations between 1 and 4),
  check (cardinality(tips) in (0, 4))
);

alter table public.student_pip_tips enable row level security;
revoke all on public.student_pip_tips from public, anon, authenticated, service_role;
grant select, insert, update on public.student_pip_tips to service_role;

create function public.claim_student_pip_tips(p_student uuid, p_owner uuid, p_profile_key text)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_claim uuid := gen_random_uuid();
  v_day date := timezone('Asia/Kolkata', now())::date;
begin
  perform 1 from public.students where id = p_student and owner_id = p_owner and is_active for share;
  if not found then return null; end if;

  insert into public.student_pip_tips as cache (student_id, owner_id, claim_id, refresh_after, usage_day, generations)
  values (p_student, p_owner, v_claim, now() + interval '10 minutes', v_day, 1)
  on conflict (student_id) do update set
    claim_id = excluded.claim_id,
    refresh_after = excluded.refresh_after,
    usage_day = excluded.usage_day,
    generations = case when cache.usage_day = v_day then cache.generations + 1 else 1 end,
    owner_id = excluded.owner_id,
    profile_key = case when cache.owner_id = p_owner then cache.profile_key else null end,
    tips = case when cache.owner_id = p_owner then cache.tips else '{}' end
  where cache.refresh_after <= now()
    and (cache.usage_day <> v_day or cache.generations < 4)
    and (cache.owner_id <> p_owner or cache.profile_key is distinct from p_profile_key)
  returning claim_id into v_claim;
  return v_claim;
end;
$$;

revoke all on function public.claim_student_pip_tips(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.claim_student_pip_tips(uuid, uuid, text) to service_role;

commit;
