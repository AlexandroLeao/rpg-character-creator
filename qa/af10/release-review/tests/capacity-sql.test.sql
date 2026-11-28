-- REVIEW ONLY; disposable PostgreSQL; rollback all fixtures.
\set ON_ERROR_STOP on
begin;
do $$
declare n integer; p text:='v1.abcdefgh.ijklmnop.qrstuvwx'; a text:=repeat('a',43); l text:=repeat('b',43); health jsonb;
begin
 if exists(select 1 from public.af10_release_flows) then raise exception 'Nonempty flow table'; end if;
 update public.af10_release_verification_budget set used=0,window_started_at=clock_timestamp();
 for n in 1..23 loop
   if not public.af10_release_flow_reserve(lpad(n::text,43,'x'),lpad(n::text,64,'a'),repeat('c',64),p) then raise exception 'Early capacity denial'; end if;
 end loop;
 if not public.af10_release_consume_verification() then raise exception 'Verification below warning denied'; end if;
 if not public.af10_release_flow_reserve(a,repeat('f',64),repeat('e',64),p) then raise exception '24th row denied'; end if;
 health:=public.af10_release_cleanup_health();
 if health->>'total' is distinct from '24' or health->>'warning' is distinct from 'true' then raise exception 'Warning incorrect'; end if;
 if public.af10_release_consume_verification() or public.af10_release_flow_reserve(repeat('z',43),repeat('d',64),repeat('e',64),p) then raise exception 'New start admitted at threshold'; end if;
 if (select used from public.af10_release_verification_budget where singleton)<>1 then raise exception 'Closed capacity charged budget'; end if;
 update public.af10_release_flows set phase='ready' where id=a;
 if public.af10_release_flow_take(a,repeat('f',64),repeat('e',64),repeat('d',64)) is distinct from p then raise exception 'Existing take blocked'; end if;
 if not public.af10_release_flow_ack(a,repeat('f',64),repeat('e',64),repeat('d',64)) then raise exception 'Existing ack blocked'; end if;
 if not public.af10_release_consume_verification() then raise exception 'Capacity did not reopen'; end if;
 if not public.af10_release_flow_reserve(a,repeat('f',64),repeat('e',64),p) then raise exception 'Reserve did not reopen'; end if;
 if public.af10_release_flow_claim(a,repeat('f',64),l) is distinct from p then raise exception 'Existing callback blocked'; end if;
 update public.af10_release_flows set lease_until=clock_timestamp()-interval '1 second' where id=a;
 if public.af10_release_flow_cleanup_claim(l)->>'id' is distinct from a then raise exception 'Cleanup blocked'; end if;
 if not public.af10_release_flow_cleanup_defer(a,l) then raise exception 'Uncertain cleanup not deferred'; end if;
 if not exists(select 1 from public.af10_release_flows where id=a and phase='cleanup' and payload=p) then raise exception 'Uncertain evidence lost'; end if;
 if public.af10_release_consume_verification() then raise exception 'Uncertainty did not retain capacity'; end if;
 raise notice 'PASS: warning gate, budget preserved, existing flows and retained quarantine';
end $$;
rollback;
