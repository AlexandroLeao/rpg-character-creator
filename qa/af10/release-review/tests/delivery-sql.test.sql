-- REVIEW ONLY; disposable local DB. Fixtures always rolled back.
\set ON_ERROR_STOP on
begin;
do $$
declare a text:=repeat('a',43); b text:=repeat('b',64); t text:=repeat('c',64); d text:=repeat('d',64); p text:='v1.abcdefgh.ijklmnop.qrstuvwx'; l text:=repeat('e',43); x jsonb;
begin
 if exists(select 1 from public.af10_release_flows) then raise exception 'Nonempty flow table'; end if;
 if not public.af10_release_flow_reserve(a,b,t,p) then raise exception 'reserve'; end if;
 update public.af10_release_flows set phase='ready' where id=a;
 if public.af10_release_flow_ack(a,b,t,d) then raise exception 'ack before delivery'; end if;
 if public.af10_release_flow_take(a,b,t,d) is distinct from p then raise exception 'take failed'; end if;
 if public.af10_release_flow_take(a,b,t,d) is not null then raise exception 'take replay'; end if;
 if not exists(select 1 from public.af10_release_flows where id=a and phase='delivered' and payload=p) then raise exception 'compensation evidence lost'; end if;
 if public.af10_release_flow_ack(a,b,t,repeat('f',64)) or public.af10_release_flow_ack(a,repeat('f',64),t,d) or public.af10_release_flow_ack(a,b,repeat('f',64),d) then raise exception 'wrong proof accepted'; end if;
 if not public.af10_release_flow_ack(a,b,t,d) then raise exception 'ack must succeed'; end if;
 if public.af10_release_flow_ack(a,b,t,d) then raise exception 'ack replay'; end if;
 if not public.af10_release_flow_reserve(a,b,t,p) then raise exception 'reserve 2'; end if;
 update public.af10_release_flows set phase='ready' where id=a;
 if public.af10_release_flow_take(a,b,t,d) is distinct from p then raise exception 'take 2'; end if;
 update public.af10_release_flows set expires_at=clock_timestamp()-interval '1 second' where id=a;
 if public.af10_release_flow_ack(a,b,t,d) then raise exception 'expired ack'; end if;
 x:=public.af10_release_flow_cleanup_claim(l);
 if x->>'from' is distinct from 'delivered' or x->>'payload' is distinct from p then raise exception 'lost delivery not compensatable'; end if;
 if public.af10_release_flow_ack(a,b,t,d) then raise exception 'ack during cleanup'; end if;
 if not public.af10_release_flow_cleanup_done(a,l) then raise exception 'cleanup failed'; end if;
 if has_function_privilege('anon','public.af10_release_flow_ack(text,text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.af10_release_flow_take(text,text,text,text)','EXECUTE') then raise exception 'unexpected grant'; end if;
 raise notice 'PASS: one-time disclosure, proof binding, retained evidence, expiry and grants';
end $$;
rollback;
