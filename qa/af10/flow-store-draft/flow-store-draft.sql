-- Local laboratory only. No hosted migration. Server-held keys never enter SQL.
create table public.af10_lab_flows (
 id text primary key check (id ~ '^[A-Za-z0-9_-]{43}$'),
 browser_hash text not null unique check (browser_hash ~ '^[0-9a-f]{64}$'),
 tab_hash text not null check (tab_hash ~ '^[0-9a-f]{64}$'),
 phase text not null default 'pending' check (phase in ('pending','exchanging','ready','cleanup')),
 payload text not null check (length(payload) between 20 and 24000 and payload ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'),
 expires_at timestamptz not null default (clock_timestamp()+interval '10 minutes'),
 lease text check (lease ~ '^[A-Za-z0-9_-]{43}$'),
 lease_until timestamptz,
 cleanup_from text check (cleanup_from in ('pending','exchanging','ready')),
 check ((phase in ('pending','ready') and lease is null and lease_until is null) or (phase in ('exchanging','cleanup') and lease is not null and lease_until is not null)),
 check ((phase='cleanup') = (cleanup_from is not null))
);
alter table public.af10_lab_flows enable row level security;
revoke all on public.af10_lab_flows from public, anon, authenticated, service_role;
-- Reserve before returning an authorization URL. Expired entries count until cleanup.
create function public.af10_lab_flow_reserve(p_id text,p_browser text,p_tab text,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(42160810);
 if (select count(*) from public.af10_lab_flows)>=32 then return false; end if;
 insert into public.af10_lab_flows(id,browser_hash,tab_hash,payload) values(p_id,p_browser,p_tab,p_payload) on conflict do nothing;
 return found;
end; $$;
-- Atomic claim; never replay the provider exchange after crash or timeout.
create function public.af10_lab_flow_claim(p_id text,p_browser text,p_lease text)
returns text language sql security definer set search_path='' as $$
 update public.af10_lab_flows set phase='exchanging',lease=p_lease,lease_until=clock_timestamp()+interval '60 seconds'
 where id=p_id and browser_hash=p_browser and phase='pending' and expires_at>clock_timestamp() returning payload;
$$;
-- Checkpoint encrypted session immediately after exchange, before side effects.
create function public.af10_lab_flow_checkpoint(p_id text,p_lease text,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.af10_lab_flows set payload=p_payload where id=p_id and phase='exchanging' and lease=p_lease and lease_until>clock_timestamp() and expires_at>clock_timestamp();
 return found;
end; $$;
-- Only verified, admitted, sanitized session envelope may reach ready.
create function public.af10_lab_flow_ready(p_id text,p_lease text,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.af10_lab_flows set phase='ready',payload=p_payload,lease=null,lease_until=null where id=p_id and phase='exchanging' and lease=p_lease and lease_until>clock_timestamp() and expires_at>clock_timestamp();
 return found;
end; $$;
-- At-most-once delivery, not guaranteed delivery after network failure.
create function public.af10_lab_flow_take(p_id text,p_browser text,p_tab text)
returns text language sql security definer set search_path='' as $$
 delete from public.af10_lab_flows where id=p_id and browser_hash=p_browser and tab_hash=p_tab and phase='ready' and expires_at>clock_timestamp() returning payload;
$$;
-- Expired/abandoned work is quarantined, not retried as an OAuth exchange.
-- Cleanup workers claim one row with a fresh lease; no provider success is inferred.
create function public.af10_lab_flow_cleanup_claim(p_lease text)
returns jsonb language sql security definer set search_path='' as $$
 with candidate as (
  select id from public.af10_lab_flows
  where (phase in ('pending','ready') and expires_at<=clock_timestamp()) or (phase in ('exchanging','cleanup') and lease_until<=clock_timestamp())
  order by expires_at,id limit 1 for update skip locked
 )
 update public.af10_lab_flows f set cleanup_from=case when f.phase='cleanup' then f.cleanup_from else f.phase end,phase='cleanup',lease=p_lease,lease_until=clock_timestamp()+interval '60 seconds'
 from candidate c where f.id=c.id returning jsonb_build_object('id',f.id,'payload',f.payload,'from',f.cleanup_from);
$$;
-- A failed or uncertain cleanup stays quarantined and consumes capacity.
create function public.af10_lab_flow_cleanup_done(p_id text,p_lease text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from public.af10_lab_flows where id=p_id and phase='cleanup' and lease=p_lease and lease_until>clock_timestamp();
 return found;
end; $$;
revoke all on function public.af10_lab_flow_reserve(text,text,text,text),public.af10_lab_flow_claim(text,text,text),public.af10_lab_flow_checkpoint(text,text,text),public.af10_lab_flow_ready(text,text,text),public.af10_lab_flow_take(text,text,text),public.af10_lab_flow_cleanup_claim(text),public.af10_lab_flow_cleanup_done(text,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_lab_flow_reserve(text,text,text,text),public.af10_lab_flow_claim(text,text,text),public.af10_lab_flow_checkpoint(text,text,text),public.af10_lab_flow_ready(text,text,text),public.af10_lab_flow_take(text,text,text),public.af10_lab_flow_cleanup_claim(text),public.af10_lab_flow_cleanup_done(text,text) to service_role;
