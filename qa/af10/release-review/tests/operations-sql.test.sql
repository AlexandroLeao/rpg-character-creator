-- REVIEW ONLY. Run solely against the disposable local PostgreSQL with the candidate
-- release-review schema already installed. No provider traffic. No hosted connection.
-- This script is transactional, expects an empty flow table, rolls back all fixtures.
\set ON_ERROR_STOP on
begin;
do $$
declare
 a text := repeat('a',43); b text := repeat('b',43);
 l1 text := repeat('c',43); l2 text := repeat('d',43);
 p text := 'v1.abcdefgh.ijklmnop.qrstuvwx';
 r jsonb; i integer;
begin
 if exists(select 1 from public.af10_release_flows) then raise exception 'STOP: nonempty flow store'; end if;
 if not public.af10_release_flow_reserve(a,repeat('a',64),repeat('b',64),p) then raise exception 'reserve a'; end if;
 if not public.af10_release_flow_reserve(b,repeat('b',64),repeat('c',64),p) then raise exception 'reserve b'; end if;
 if public.af10_release_flow_claim(a,repeat('a',64),l1) is distinct from p then raise exception 'claim a'; end if;
 update public.af10_release_flows set expires_at=clock_timestamp()-interval '2 minutes',lease_until=clock_timestamp()-interval '2 minutes' where id=a;
 update public.af10_release_flows set expires_at=clock_timestamp()-interval '1 minute' where id=b;
 r:=public.af10_release_flow_cleanup_claim(l2);
 if r->>'id' is distinct from a or r->>'from' is distinct from 'exchanging' then raise exception 'first eligibility'; end if;
 if public.af10_release_flow_cleanup_checkpoint(a,l1,p) is distinct from false then raise exception 'stale checkpoint accepted'; end if;
 if public.af10_release_flow_cleanup_checkpoint(a,l2,'v1.abcdefgh.ijklmnop.abcdefgh') is distinct from true then raise exception 'cleanup checkpoint failed'; end if;
 if public.af10_release_flow_cleanup_defer(a,l1) is distinct from false then raise exception 'stale lease accepted'; end if;
 if public.af10_release_flow_cleanup_defer(a,l2) is distinct from true then raise exception 'defer failed'; end if;
 if public.af10_release_flow_cleanup_checkpoint(a,l2,p) is distinct from false then raise exception 'deferred checkpoint accepted'; end if;
 if public.af10_release_flow_cleanup_done(a,l2) is distinct from false then raise exception 'deferred lease still owns row'; end if;
 r:=public.af10_release_flow_cleanup_claim(l1);
 if r->>'id' is distinct from b or r->>'from' is distinct from 'pending' then raise exception 'backoff starved eligible row'; end if;
 if public.af10_release_flow_cleanup_done(b,l1) is distinct from true then raise exception 'cleanup failed'; end if;
 if public.af10_release_flow_cleanup_claim(l1) is not null then raise exception 'backoff ignored'; end if;
 update public.af10_release_flows set retry_at=clock_timestamp()-interval '1 second' where id=a;
 r:=public.af10_release_flow_cleanup_claim(l1);
 if r->>'id' is distinct from a or r->>'from' is distinct from 'exchanging' or r->>'payload' is distinct from 'v1.abcdefgh.ijklmnop.abcdefgh' then raise exception 'quarantine checkpoint lost'; end if;
 if public.af10_release_flow_claim(a,repeat('a',64),l2) is not null then raise exception 'exchange replay'; end if;
 if public.af10_release_flow_cleanup_defer(a,l1) is distinct from true then raise exception 'second defer'; end if;
 if not exists(select 1 from public.af10_release_flows where id=a and cleanup_attempts=2 and retry_at>clock_timestamp()+interval '100 seconds') then raise exception 'backoff not increased'; end if;
 update public.af10_release_begin_budget set used=0,window_started_at=clock_timestamp();
 update public.af10_release_verification_budget set used=0,window_started_at=clock_timestamp();
 for i in 1..80 loop if public.af10_release_consume_verification() is distinct from true then raise exception 'verification budget early denial'; end if; end loop;
 if public.af10_release_consume_verification() is distinct from false then raise exception 'verification cap'; end if;
 for i in 1..20 loop if public.af10_release_consume_begin() is distinct from true then raise exception 'authorization budget consumed by verification'; end if; end loop;
 if public.af10_release_consume_begin() is distinct from false then raise exception 'authorization cap'; end if;
 if has_function_privilege('anon','public.af10_release_consume_verification()','EXECUTE') or has_function_privilege('authenticated','public.af10_release_flow_cleanup_defer(text,text)','EXECUTE') then raise exception 'unexpected grant'; end if;
 if public.af10_release_cleanup_health()->>'total' is distinct from '1' or public.af10_release_cleanup_health()->>'cleanup' is distinct from '1' then raise exception 'health count'; end if;
 if has_function_privilege('anon','public.af10_release_cleanup_health()','EXECUTE') then raise exception 'health grant'; end if;
 if public.af10_release_session_absent('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222') is distinct from true then raise exception 'absence proof'; end if;
 if public.af10_release_session_absent(null,'22222222-2222-4222-8222-222222222222') is distinct from false then raise exception 'invalid absence proof'; end if;
 if has_function_privilege('anon','public.af10_release_session_absent(uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','public.af10_release_flow_cleanup_checkpoint(text,text,text)','EXECUTE') then raise exception 'unexpected reconciliation grant'; end if;
 raise notice 'PASS: eligibility, backoff, stale lease, quarantine, separated budgets, grants';
end $$;
rollback;
