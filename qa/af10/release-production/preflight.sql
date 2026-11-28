-- AF-10 public release preflight: strictly read-only.
-- Execute in the ORIGINAL Supabase project sehadzbpkqtycalemjrg only.
-- No emails, user IDs, tokens, hashes, or individual rows are returned.
select jsonb_build_object(
 'accounts', (select jsonb_build_object(
   'total',count(*),
   'legacy_email',count(*) filter(where raw_app_meta_data->>'provider'='email' and is_anonymous=false),
   'google',count(*) filter(where raw_app_meta_data->>'provider'='google' and is_anonymous=false),
   'unknown_or_other',count(*) filter(where coalesce(raw_app_meta_data->>'provider','') not in ('email','google') or is_anonymous is distinct from false)
 ) from auth.users),
 'characters', (select count(*) from public.characters),
 'orphan_characters', (select count(*) from public.characters c where not exists(select 1 from auth.users u where u.id=c.user_id)),
 'characters_rls', (select c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='characters'),
 'character_policies', (select coalesce(jsonb_agg(jsonb_build_object('name',policyname,'permissive',permissive,'roles',roles,'command',cmd,'using',qual,'check',with_check) order by policyname),'[]'::jsonb) from pg_policies where schemaname='public' and tablename='characters'),
 'af10_existing_tables', (select count(*) from pg_tables where schemaname='public' and left(tablename,13)='af10_release_'),
 'af10_existing_functions', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and left(p.proname,13)='af10_release_')
) as release_preflight;
