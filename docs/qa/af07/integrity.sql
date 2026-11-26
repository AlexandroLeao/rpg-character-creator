-- Each assertion either emits a fixed marker or raises an error. All changes roll back.
begin;
set local statement_timeout = '30s';
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.characters'::regclass and contype='u' and conkey = array[(select attnum from pg_attribute where attrelid='public.characters'::regclass and attname='user_id')]::smallint[]) then raise exception 'unique owner missing'; end if;
end $$;
select 'AF07:unique-owner';
do $$ begin
 begin
  update public.characters set name=' ' where user_id=md5('af07-user-1')::uuid;
  raise exception 'invalid name accepted';
 exception when check_violation then null; end;
 begin
  update public.characters set motivation='invalid' where user_id=md5('af07-user-1')::uuid;
  raise exception 'invalid motivation accepted';
 exception when check_violation then null; end;
 begin
  insert into public.characters(user_id,name,character_class,ancestry,background,weapon,artifact,personality,aura,companion,motivation)
  values(md5('af07-orphan')::uuid,'Orphan','mage','elf','scholar','staff','arcane-seal','curious','arcane','owl','protection');
  raise exception 'orphan accepted';
 exception when foreign_key_violation then null; end;
end $$;
select 'AF07:check-name-23514';
select 'AF07:check-motivation-23514';
select 'AF07:foreign-key-23503';
savepoint before_change;
update public.characters set name='TEMPORARY' where user_id=md5('af07-user-1')::uuid;
do $$ begin
 if not exists(select 1 from public.characters where user_id=md5('af07-user-1')::uuid and name='TEMPORARY' and updated_at=transaction_timestamp()) then raise exception 'update or timestamp failed'; end if;
end $$;
select 'AF07:timestamp-trigger';
rollback to savepoint before_change;
do $$ begin
 if not exists(select 1 from public.characters where user_id=md5('af07-user-1')::uuid and name='AF07 1') then raise exception 'savepoint rollback failed'; end if;
end $$;
select 'AF07:savepoint-rollback';
set local role authenticated;
select set_config('request.jwt.claim.sub',md5('af07-user-1')::uuid::text,true);
do $$ declare n bigint; begin
 select count(*) into n from public.characters;
 if n<>1 or not exists(select 1 from public.characters where user_id=md5('af07-user-1')::uuid) then raise exception 'RLS visibility mismatch'; end if;
 update public.characters set name='DENIED' where user_id=md5('af07-user-2')::uuid;
 get diagnostics n=row_count; if n<>0 then raise exception 'cross-owner update'; end if;
 delete from public.characters where user_id=md5('af07-user-2')::uuid;
 get diagnostics n=row_count; if n<>0 then raise exception 'cross-owner delete'; end if;
 begin
  update public.characters set user_id=md5('af07-user-10001')::uuid;
  raise exception 'ownership rewritten';
 exception when insufficient_privilege then null; end;
 begin
  insert into public.characters(user_id,name,character_class,ancestry,background,weapon,artifact,personality,aura,companion,motivation)
  values(md5('af07-user-10001')::uuid,'Spoofed','mage','elf','scholar','staff','arcane-seal','curious','arcane','owl','protection');
  raise exception 'cross-owner insert';
 exception when insufficient_privilege then null; end;
end $$;
select 'AF07:rls-own-only';
select 'AF07:rls-update-zero';
select 'AF07:rls-delete-zero';
select 'AF07:ownership-42501';
select 'AF07:rls-insert-42501';
reset role;
set local role anon;
do $$ begin
 begin
  perform count(*) from public.characters;
  raise exception 'anonymous read accepted';
 exception when insufficient_privilege then null; end;
end $$;
select 'AF07:anon-select-42501';
reset role;
delete from auth.users where id=md5('af07-user-2')::uuid;
do $$ begin
 if exists(select 1 from public.characters where user_id=md5('af07-user-2')::uuid) then raise exception 'cascade failed'; end if;
end $$;
select 'AF07:fk-cascade';
rollback;
