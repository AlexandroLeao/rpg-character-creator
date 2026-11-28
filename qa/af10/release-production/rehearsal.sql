-- PUBLICATION DRAFT: run as one transaction; keep ROLLBACK for rehearsal.
-- Original project: sehadzbpkqtycalemjrg. Never execute against QA.
-- Requires owner approval of terms v1, verified private backup and publication window.
-- This file is not an applied migration. By default nothing is committed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
LOCK TABLE auth.users IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.characters IN SHARE ROW EXCLUSIVE MODE;
DO $preflight$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='characters' AND c.relrowsecurity)
    THEN RAISE EXCEPTION 'AF10: characters RLS unavailable'; END IF;
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='characters') <> 4
    OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='characters'
      AND policyname IN ('characters_select_own','characters_insert_own','characters_update_own','characters_delete_own')
      AND permissive='PERMISSIVE' AND roles=ARRAY['authenticated']::name[]
      AND (qual IS NULL OR qual LIKE '%auth.uid()%') AND (with_check IS NULL OR with_check LIKE '%auth.uid()%')) <> 4
    THEN RAISE EXCEPTION 'AF10: unexpected character policies'; END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE raw_app_meta_data->>'provider' IS DISTINCT FROM 'email' OR is_anonymous IS DISTINCT FROM false)
    THEN RAISE EXCEPTION 'AF10: unexpected legacy account origin'; END IF;
  IF EXISTS (SELECT 1 FROM public.characters c WHERE NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=c.user_id))
    THEN RAISE EXCEPTION 'AF10: orphan character'; END IF;
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND left(tablename,13)='af10_release_')
    OR EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND left(p.proname,13)='af10_release_')
    THEN RAISE EXCEPTION 'AF10: preexisting release objects'; END IF;
END;
$preflight$;

-- Step 1: 01-consent.sql
-- Server must validate actual identity, flow intent, and user acknowledgement separately.
create table public.af10_release_terms_versions (
  version text primary key,
  created_at timestamptz not null default now()
);
insert into public.af10_release_terms_versions(version) values ('af10-terms-v1');
create table public.af10_release_terms_acceptances (
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null references public.af10_release_terms_versions(version),
  accepted_at timestamptz not null default now(),
  primary key (user_id, terms_version)
);
alter table public.af10_release_terms_versions enable row level security;
alter table public.af10_release_terms_acceptances enable row level security;
revoke all on public.af10_release_terms_versions, public.af10_release_terms_acceptances from public, anon, authenticated, service_role;
grant select on public.af10_release_terms_versions, public.af10_release_terms_acceptances to service_role;
grant insert (user_id, terms_version) on public.af10_release_terms_acceptances to service_role;


-- Step 2: 02-admission.sql
-- No production migration. An admission means server verified CAPTCHA, terms,
-- provider exchange and exact session; this SQL alone does not verify CAPTCHA.
create table public.af10_release_session_admissions (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null default 'af10-terms-v1',
  admitted_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 day'),
  foreign key (user_id, terms_version)
    references public.af10_release_terms_acceptances(user_id, terms_version) on delete cascade,
  check (terms_version = 'af10-terms-v1'),
  check (expires_at > admitted_at)
);
alter table public.af10_release_session_admissions enable row level security;
revoke all on public.af10_release_session_admissions from public, anon, authenticated, service_role;
grant select on public.af10_release_session_admissions to service_role;

-- Backend only: the caller must obtain these IDs from the same verified token.
-- Do not trust IDs from a browser request. No renewal by repeating this call.
create function public.af10_release_admit_session(p_user_id uuid, p_session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_user_id)
     or not exists (select 1 from public.af10_release_terms_acceptances a where a.user_id=p_user_id and a.terms_version='af10-terms-v1') then
    return false;
  end if;
  insert into public.af10_release_session_admissions(session_id,user_id) values (p_session_id,p_user_id)
  on conflict (session_id) do nothing;
  return exists (select 1 from public.af10_release_session_admissions a
    where a.session_id=p_session_id and a.user_id=p_user_id and a.expires_at>now());
end;
$$;
revoke all on function public.af10_release_admit_session(uuid,uuid) from public, anon, authenticated, service_role;
-- Admission invoked only by the SECURITY DEFINER finalize function.

-- Evaluate signed JWT claims supplied by PostgREST (never user_metadata).
-- Unknown/malformed methods deny; OAuth anywhere in AMR requires admission.
-- Allowlisted existing methods must be checked against installed Auth in lab.
create function public.af10_release_character_admitted()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := auth.jwt();
  methods jsonb := claims->'amr';
  sid text := claims->>'session_id';
  uid uuid := auth.uid();
  oauth_used boolean;
  legacy_used boolean;
begin
  if uid is null or sid is null or sid !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or claims->>'role' is distinct from 'authenticated'
     or claims->>'is_anonymous' is distinct from 'false'
     or claims ? 'client_id'
     or jsonb_typeof(methods) is distinct from 'array' then return false; end if;
  if jsonb_array_length(methods)=0 then return false; end if;
  if exists (select 1 from jsonb_array_elements(methods) m
     where jsonb_typeof(m) is distinct from 'object' or jsonb_typeof(m->'method') is distinct from 'string'
        or m->>'method' not in ('oauth','password','otp','recovery','magiclink','email/signup','email_change','token_refresh','totp')) then return false; end if;
  select exists (select 1 from jsonb_array_elements(methods) m where m->>'method'='oauth'),
         exists (select 1 from jsonb_array_elements(methods) m where m->>'method' in ('password','otp','recovery','magiclink','email/signup','email_change'))
  into oauth_used,legacy_used;
  if oauth_used then
    return exists (select 1 from public.af10_release_session_admissions a join auth.sessions s on s.id=a.session_id and s.user_id=a.user_id
      where a.session_id=sid::uuid and a.user_id=uid and a.expires_at>now());
  end if;
  return legacy_used;
end;
$$;
revoke all on function public.af10_release_character_admitted() from public, anon, authenticated, service_role;
grant execute on function public.af10_release_character_admitted() to authenticated;
-- Restrictive policy combines with the existing four permissive owner policies;
-- it cannot grant access to any other owner's record.
create policy af10_release_character_session_gate on public.characters as restrictive
  for all to authenticated using ((select public.af10_release_character_admitted()))
  with check ((select public.af10_release_character_admitted()));


-- Step 3: 03-flow-store.sql
create table public.af10_release_flows (
 id text primary key check (id ~ '^[A-Za-z0-9_-]{43}$'),
 browser_hash text not null unique check (browser_hash ~ '^[0-9a-f]{64}$'),
 tab_hash text not null check (tab_hash ~ '^[0-9a-f]{64}$'),
 phase text not null default 'pending' check (phase in ('pending','exchanging','ready','delivered','cleanup')),
 payload text not null check (length(payload) between 20 and 24000 and payload ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'),
 expires_at timestamptz not null default (clock_timestamp()+interval '10 minutes'),
 lease text check (lease ~ '^[A-Za-z0-9_-]{43}$'),
 lease_until timestamptz,
 retry_at timestamptz,
 cleanup_attempts integer not null default 0 check(cleanup_attempts between 0 and 8),
 delivery_hash text check (delivery_hash ~ '^[0-9a-f]{64}$'),
 cleanup_from text check (cleanup_from in ('pending','exchanging','ready','delivered')),
 check (phase<>'delivered' or delivery_hash is not null),
 check ((phase in ('pending','ready','delivered') and lease is null and lease_until is null) or (phase in ('exchanging','cleanup') and lease is not null and lease_until is not null)),
 check ((phase='cleanup') = (cleanup_from is not null))
);
alter table public.af10_release_flows enable row level security;
revoke all on public.af10_release_flows from public, anon, authenticated, service_role;
-- Reserve before returning an authorization URL. Expired entries count until cleanup.
create function public.af10_release_flow_reserve(p_id text,p_browser text,p_tab text,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(42160810);
 -- Prevent new starts at the review warning threshold. The 32-row hard-cap
 -- remains a defensive limit for inventory inherited from an earlier version.
 if (select count(*) from public.af10_release_flows)>=24 then return false; end if;
 insert into public.af10_release_flows(id,browser_hash,tab_hash,payload) values(p_id,p_browser,p_tab,p_payload) on conflict do nothing;
 return found;
end; $$;
-- Atomic claim; never replay the provider exchange after crash or timeout.
create function public.af10_release_flow_claim(p_id text,p_browser text,p_lease text)
returns text language sql security definer set search_path='' as $$
 update public.af10_release_flows set phase='exchanging',lease=p_lease,lease_until=clock_timestamp()+interval '60 seconds'
 where id=p_id and browser_hash=p_browser and phase='pending' and expires_at>clock_timestamp() returning payload;
$$;
-- Checkpoint encrypted session immediately after exchange, before side effects.
create function public.af10_release_flow_checkpoint(p_id text,p_lease text,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.af10_release_flows set payload=p_payload where id=p_id and phase='exchanging' and lease=p_lease and lease_until>clock_timestamp() and expires_at>clock_timestamp();
 return found;
end; $$;
-- At-most-once disclosure. Retain compensation material until a matching receipt
-- is acknowledged or the original deadline is reached. No second take.
create function public.af10_release_flow_take(p_id text,p_browser text,p_tab text,p_delivery_hash text)
returns text language sql security definer set search_path='' as $$
 update public.af10_release_flows set phase='delivered',delivery_hash=p_delivery_hash
 where id=p_id and browser_hash=p_browser and tab_hash=p_tab and phase='ready' and expires_at>clock_timestamp()
 and p_delivery_hash ~ '^[0-9a-f]{64}$' returning payload;
$$;
create function public.af10_release_flow_ack(p_id text,p_browser text,p_tab text,p_delivery_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from public.af10_release_flows where id=p_id and browser_hash=p_browser and tab_hash=p_tab
 and phase='delivered' and expires_at>clock_timestamp() and delivery_hash=p_delivery_hash;
 return found;
end; $$;
revoke all on function public.af10_release_flow_ack(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_release_flow_ack(text,text,text,text) to service_role;
-- Expired/abandoned work is quarantined, not retried as an OAuth exchange.
-- Cleanup workers claim one row with a fresh lease; no provider success is inferred.
create function public.af10_release_flow_cleanup_claim(p_lease text)
returns jsonb language sql security definer set search_path='' as $$
 with candidate as (
  select id from public.af10_release_flows
  where (phase in ('pending','ready','delivered') and expires_at<=clock_timestamp()) or (phase in ('exchanging','cleanup') and lease_until<=clock_timestamp() and (retry_at is null or retry_at<=clock_timestamp()))
  order by case when phase in ('pending','ready','delivered') then expires_at else greatest(lease_until,coalesce(retry_at,lease_until)) end,id limit 1 for update skip locked
 )
 update public.af10_release_flows f set cleanup_from=case when f.phase='cleanup' then f.cleanup_from else f.phase end,phase='cleanup',lease=p_lease,lease_until=clock_timestamp()+interval '60 seconds',retry_at=null
 from candidate c where f.id=c.id returning jsonb_build_object('id',f.id,'payload',f.payload,'from',f.cleanup_from);
$$;
-- Cleanup checkpoint records refresh intent and rotated credentials under a live lease.
create function public.af10_release_flow_cleanup_checkpoint(p_id text,p_lease text,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.af10_release_flows set payload=p_payload where id=p_id and phase='cleanup' and lease=p_lease and lease_until>clock_timestamp();
 return found;
end; $$;
revoke all on function public.af10_release_flow_cleanup_checkpoint(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_release_flow_cleanup_checkpoint(text,text,text) to service_role;
-- Failed cleanup remains quarantined with bounded exponential backoff (60s to 15m).
-- Lease ownership is mandatory; no deletion, no exchange replay.
create function public.af10_release_flow_cleanup_defer(p_id text,p_lease text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.af10_release_flows set cleanup_attempts=least(cleanup_attempts+1,8),
 lease_until=clock_timestamp(),retry_at=clock_timestamp()+make_interval(secs=>least(900,60*(1 << least(cleanup_attempts,4))))
 where id=p_id and phase='cleanup' and lease=p_lease and lease_until>clock_timestamp();
 return found;
end; $$;
revoke all on function public.af10_release_flow_cleanup_defer(text,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_release_flow_cleanup_defer(text,text) to service_role;
-- A failed or uncertain cleanup stays quarantined and consumes capacity.
create function public.af10_release_flow_cleanup_done(p_id text,p_lease text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from public.af10_release_flows where id=p_id and phase='cleanup' and lease=p_lease and lease_until>clock_timestamp();
 return found;
end; $$;
revoke all on function public.af10_release_flow_reserve(text,text,text,text),public.af10_release_flow_claim(text,text,text),public.af10_release_flow_checkpoint(text,text,text),public.af10_release_flow_take(text,text,text,text),public.af10_release_flow_cleanup_claim(text),public.af10_release_flow_cleanup_done(text,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_release_flow_reserve(text,text,text,text),public.af10_release_flow_claim(text,text,text),public.af10_release_flow_checkpoint(text,text,text),public.af10_release_flow_take(text,text,text,text),public.af10_release_flow_cleanup_claim(text),public.af10_release_flow_cleanup_done(text,text) to service_role;

-- Service-only aggregate health; never expose IDs, tokens, or encrypted payloads.
-- Hard-cap inventory reference: 32. New starts are stopped at 24 in this review policy.
create function public.af10_release_cleanup_health()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('total',count(*),'cleanup',count(*) filter(where phase='cleanup'),
  'available',greatest(0,32-count(*)), 'warning',count(*)>=24,'saturated',count(*)>=32)
 from public.af10_release_flows;
$$;
revoke all on function public.af10_release_cleanup_health() from public,anon,authenticated,service_role;
grant execute on function public.af10_release_cleanup_health() to service_role;


-- Step 4: 04-finalize.sql
create function public.af10_release_flow_prepare(p_id text,p_browser text,p_previous text,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.af10_release_flows set payload=p_payload
 where id=p_id and browser_hash=p_browser and phase='pending' and payload=p_previous and expires_at>clock_timestamp();
 return found;
end; $$;
revoke all on function public.af10_release_flow_prepare(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_release_flow_prepare(text,text,text,text) to service_role;
-- Final admission and ready publication are one transaction, under the same lease.
-- Caller provides identity/session from server-verified JWT, never browser input.
create function public.af10_release_flow_finalize(p_id text,p_lease text,p_user_id uuid,p_session_id uuid,p_token_expires_at bigint,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.af10_release_flows where id=p_id and phase='exchanging' and lease=p_lease and lease_until>clock_timestamp() and expires_at>clock_timestamp() for update;
 if not found or p_token_expires_at is null or to_timestamp(p_token_expires_at)-interval '30 seconds'<=clock_timestamp() then return false; end if;
 if not public.af10_release_admit_session(p_user_id,p_session_id) then return false; end if;
 update public.af10_release_flows set phase='ready',payload=p_payload,lease=null,lease_until=null,expires_at=least(expires_at,to_timestamp(p_token_expires_at)-interval '30 seconds') where id=p_id and phase='exchanging' and lease=p_lease and lease_until>clock_timestamp() and expires_at>clock_timestamp();
 if not found then raise exception 'OAuth transaction expired'; end if;
 return true;
end; $$;
revoke all on function public.af10_release_flow_finalize(text,text,uuid,uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_release_flow_finalize(text,text,uuid,uuid,bigint,text) to service_role;
-- Exact-session admission revocation; idempotent; never affects other sessions.
create function public.af10_release_revoke_admission(p_user_id uuid,p_session_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from public.af10_release_session_admissions where user_id=p_user_id and session_id=p_session_id;
 return true;
end; $$;
revoke all on function public.af10_release_revoke_admission(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.af10_release_revoke_admission(uuid,uuid) to service_role;

-- Exact absence proof only; no writes to auth schema or exposure of session details.
-- A mismatched owner with the same session ID is NOT treated as absence.
create function public.af10_release_session_absent(p_user_id uuid,p_session_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_user_id is not null and p_session_id is not null
 and not exists(select 1 from auth.sessions s where s.id=p_session_id)
 and not exists(select 1 from public.af10_release_session_admissions a where a.session_id=p_session_id);
$$;
revoke all on function public.af10_release_session_absent(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.af10_release_session_absent(uuid,uuid) to service_role;


-- Step 5: 05-account-origin.sql
-- Snapshot the Auth-owned initial provider, not mutable user_metadata or current AMR.
-- Unknown origin is restricted, not silently grandfathered. Verify production Auth
-- version and existing population before any hosted migration. No automatic rollout.
create table public.af10_release_account_origins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  initial_email boolean not null,
  first_admitted_at timestamptz
);
alter table public.af10_release_account_origins enable row level security;
revoke all on public.af10_release_account_origins from public,anon,authenticated,service_role;
-- Block concurrent inserts while installing the capture trigger and backfilling.
lock table auth.users in share row exclusive mode;
create function public.af10_release_capture_origin()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.af10_release_account_origins(user_id,initial_email)
 values (new.id,coalesce(new.raw_app_meta_data->>'provider'='email' and not new.is_anonymous,false));
 return new;
end; $$;
revoke all on function public.af10_release_capture_origin() from public,anon,authenticated,service_role;
create trigger af10_release_capture_origin after insert on auth.users
for each row execute function public.af10_release_capture_origin();
insert into public.af10_release_account_origins(user_id,initial_email)
select id,coalesce(raw_app_meta_data->>'provider'='email' and not is_anonymous,false)
from auth.users;

create or replace function public.af10_release_admit_session(p_user_id uuid, p_session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_user_id)
     or not exists (select 1 from public.af10_release_terms_acceptances a where a.user_id=p_user_id and a.terms_version='af10-terms-v1') then
    return false;
  end if;
  insert into public.af10_release_session_admissions(session_id,user_id) values (p_session_id,p_user_id)
  on conflict (session_id) do nothing;
  if not exists (select 1 from public.af10_release_session_admissions a
    where a.session_id=p_session_id and a.user_id=p_user_id and a.expires_at>now()) then return false; end if;
  -- Called within flow_finalize: durable account enrollment rolls back with it.
  update public.af10_release_account_origins set first_admitted_at=coalesce(first_admitted_at,now())
    where user_id=p_user_id;
  if not found then raise exception 'Account origin unavailable'; end if;
  return true;
end;
$$;
revoke all on function public.af10_release_admit_session(uuid,uuid) from public, anon, authenticated, service_role;
-- Admission invoked only by the SECURITY DEFINER finalize function.


create or replace function public.af10_release_character_admitted()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := auth.jwt();
  methods jsonb := claims->'amr';
  sid text := claims->>'session_id';
  uid uuid := auth.uid();
  oauth_used boolean;
  legacy_used boolean;
begin
  if uid is null or sid is null or sid !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or claims->>'role' is distinct from 'authenticated'
     or claims->>'is_anonymous' is distinct from 'false'
     or claims ? 'client_id'
     or jsonb_typeof(methods) is distinct from 'array' then return false; end if;
  if jsonb_array_length(methods)=0 then return false; end if;
  if exists (select 1 from jsonb_array_elements(methods) m
     where jsonb_typeof(m) is distinct from 'object' or jsonb_typeof(m->'method') is distinct from 'string'
        or m->>'method' not in ('oauth','password','otp','recovery','magiclink','email/signup','email_change','token_refresh','totp')) then return false; end if;
  select exists (select 1 from jsonb_array_elements(methods) m where m->>'method'='oauth'),
         exists (select 1 from jsonb_array_elements(methods) m where m->>'method' in ('password','otp','recovery','magiclink','email/signup','email_change'))
  into oauth_used,legacy_used;
  if oauth_used then
    return exists (select 1 from public.af10_release_session_admissions a join auth.sessions s on s.id=a.session_id and s.user_id=a.user_id
      where a.session_id=sid::uuid and a.user_id=uid and a.expires_at>now());
  end if;
  -- Recovery/password/OTP alone never upgrades a restricted account.
  return legacy_used and exists (select 1 from public.af10_release_account_origins a
    where a.user_id=uid and (a.initial_email or a.first_admitted_at is not null));
end;
$$;
revoke all on function public.af10_release_character_admitted() from public, anon, authenticated, service_role;
grant execute on function public.af10_release_character_admitted() to authenticated;


-- Step 6: 06-shared-budget.sql
-- Independent authorization budget across workers, after successful CAPTCHA.
-- No IP addresses, tokens or identifying data stored. Fixed minute window.
-- 20 starts per minute is a conservative lab default, not a verified production quota.
create table public.af10_release_begin_budget (
  singleton boolean primary key default true check(singleton),
  window_started_at timestamptz not null,
  used integer not null check(used between 0 and 20)
);
alter table public.af10_release_begin_budget enable row level security;
revoke all on public.af10_release_begin_budget from public, anon, authenticated, service_role;
insert into public.af10_release_begin_budget(singleton,window_started_at,used) values(true,clock_timestamp(),0);
create function public.af10_release_consume_begin()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_started timestamptz;
  v_used integer;
  v_now timestamptz;
begin
  select window_started_at, used into v_started,v_used
    from public.af10_release_begin_budget where singleton for update;
  if not found then return false; end if;
  v_now := clock_timestamp();
  if v_now >= v_started + interval '60 seconds' then
    update public.af10_release_begin_budget set window_started_at=v_now,used=1 where singleton;
    return true;
  end if;
  if v_now < v_started or v_used >= 20 then return false; end if;
  update public.af10_release_begin_budget set used=v_used+1 where singleton;
  return true;
end;
$$;
revoke all on function public.af10_release_consume_begin() from public, anon, authenticated, service_role;
grant execute on function public.af10_release_consume_begin() to service_role;

-- Independent verification budget before Siteverify; does not charge authorization.
-- No IP addresses, tokens or identifying data stored. Fixed minute window.
-- 80 verification attempts per minute is a conservative lab default, not a verified production quota.
create table public.af10_release_verification_budget (
  singleton boolean primary key default true check(singleton),
  window_started_at timestamptz not null,
  used integer not null check(used between 0 and 80)
);
alter table public.af10_release_verification_budget enable row level security;
revoke all on public.af10_release_verification_budget from public, anon, authenticated, service_role;
insert into public.af10_release_verification_budget(singleton,window_started_at,used) values(true,clock_timestamp(),0);
create function public.af10_release_consume_verification()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_started timestamptz;
  v_used integer;
  v_now timestamptz;
begin
  select window_started_at, used into v_started,v_used
    from public.af10_release_verification_budget where singleton for update;
  if not found then return false; end if;
  -- Do not contact Siteverify or charge its budget while capacity is closed.
  -- Reserve rechecks under the shared advisory lock after CAPTCHA.
  if (select count(*) from public.af10_release_flows)>=24 then return false; end if;
  v_now := clock_timestamp();
  if v_now >= v_started + interval '60 seconds' then
    update public.af10_release_verification_budget set window_started_at=v_now,used=1 where singleton;
    return true;
  end if;
  if v_now < v_started or v_used >= 80 then return false; end if;
  update public.af10_release_verification_budget set used=v_used+1 where singleton;
  return true;
end;
$$;
revoke all on function public.af10_release_consume_verification() from public, anon, authenticated, service_role;
grant execute on function public.af10_release_consume_verification() to service_role;

DO $verify$
BEGIN
  IF (SELECT count(*) FROM public.af10_release_account_origins) <> (SELECT count(*) FROM auth.users)
    OR EXISTS (SELECT 1 FROM auth.users u LEFT JOIN public.af10_release_account_origins o ON o.user_id=u.id WHERE o.user_id IS NULL OR o.initial_email IS DISTINCT FROM true)
    THEN RAISE EXCEPTION 'AF10: legacy account snapshot mismatch'; END IF;
  IF EXISTS (SELECT 1 FROM public.af10_release_terms_acceptances) OR EXISTS (SELECT 1 FROM public.af10_release_session_admissions) OR EXISTS (SELECT 1 FROM public.af10_release_flows)
    THEN RAISE EXCEPTION 'AF10: unexpected new receipt or flow'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='characters' AND policyname='af10_release_character_session_gate' AND permissive='RESTRICTIVE')
    THEN RAISE EXCEPTION 'AF10: admission gate missing'; END IF;
  IF (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND left(tablename,13)='af10_release_' AND rowsecurity) <> 7
    THEN RAISE EXCEPTION 'AF10: internal RLS mismatch'; END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND left(c.relname,13)='af10_release_' AND (has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')))
    THEN RAISE EXCEPTION 'AF10: internal privileges exposed'; END IF;
END;
$verify$;
SELECT 'AF10_REHEARSAL_OK' AS result, (SELECT count(*) FROM auth.users) AS users_preserved,
 (SELECT count(*) FROM public.characters) AS characters_preserved,
 (SELECT count(*) FROM public.af10_release_account_origins WHERE initial_email) AS legacy_origins;
ROLLBACK;
-- Do not change ROLLBACK to COMMIT before backup, full validation and explicit publication approval.
