-- Local-only extension: transition reserved pending flow to prepared pending flow.
create function public.af10_lab_flow_prepare(p_id text,p_browser text,p_previous text,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.af10_lab_flows set payload=p_payload
 where id=p_id and browser_hash=p_browser and phase='pending' and payload=p_previous and expires_at>clock_timestamp();
 return found;
end; $$;
revoke all on function public.af10_lab_flow_prepare(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_lab_flow_prepare(text,text,text,text) to service_role;
-- Final admission and ready publication are one transaction, under the same lease.
-- Caller provides identity/session from server-verified JWT, never browser input.
create function public.af10_lab_flow_finalize(p_id text,p_lease text,p_user_id uuid,p_session_id uuid,p_token_expires_at bigint,p_payload text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.af10_lab_flows where id=p_id and phase='exchanging' and lease=p_lease and lease_until>clock_timestamp() and expires_at>clock_timestamp() for update;
 if not found or p_token_expires_at is null or to_timestamp(p_token_expires_at)-interval '30 seconds'<=clock_timestamp() then return false; end if;
 if not public.af10_lab_admit_session(p_user_id,p_session_id) then return false; end if;
 update public.af10_lab_flows set phase='ready',payload=p_payload,lease=null,lease_until=null,expires_at=least(expires_at,to_timestamp(p_token_expires_at)-interval '30 seconds') where id=p_id and phase='exchanging' and lease=p_lease and lease_until>clock_timestamp() and expires_at>clock_timestamp();
 if not found then raise exception 'OAuth transaction expired'; end if;
 return true;
end; $$;
revoke all on function public.af10_lab_flow_finalize(text,text,uuid,uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.af10_lab_flow_finalize(text,text,uuid,uuid,bigint,text) to service_role;
-- Exact-session admission revocation; idempotent; never affects other sessions.
create function public.af10_lab_revoke_admission(p_user_id uuid,p_session_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from public.af10_lab_session_admissions where user_id=p_user_id and session_id=p_session_id;
 return true;
end; $$;
revoke all on function public.af10_lab_revoke_admission(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.af10_lab_revoke_admission(uuid,uuid) to service_role;
