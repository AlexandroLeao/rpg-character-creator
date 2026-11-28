-- REVIEW ONLY: do not apply to hosted database.
-- Local-only extension: transition reserved pending flow to prepared pending flow.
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
