-- Deterministic data in an empty, disposable Supabase database only.
begin;
insert into auth.users(id,email)
select md5('af07-user-' || n)::uuid, 'af07-' || n || '@example.test'
from generate_series(1,12000) as g(n);
insert into public.characters(id,user_id,name,character_class,ancestry,background,weapon,artifact,personality,aura,companion,motivation,created_at,updated_at)
select md5('af07-character-' || n)::uuid, md5('af07-user-' || n)::uuid, 'AF07 ' || n,
 (array['warrior','paladin','mage','rogue','ranger','druid','cleric','bard'])[1+(n%8)],
 'elf','scholar','staff','arcane-seal','curious','arcane','owl','protection',
 timestamptz '2026-01-01 00:00:00+00' + n * interval '1 minute',
 timestamptz '2026-01-01 00:00:00+00' + n * interval '1 minute'
from generate_series(1,10000) as g(n);
commit;
analyze public.characters;
analyze auth.users;
