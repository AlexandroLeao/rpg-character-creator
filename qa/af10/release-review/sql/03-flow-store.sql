-- REVIEW ONLY: do not apply to hosted database.
-- Local laboratory only. No hosted migration. Server-held keys never enter SQL.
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
