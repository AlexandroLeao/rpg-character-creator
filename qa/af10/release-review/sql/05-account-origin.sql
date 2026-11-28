-- REVIEW ONLY: do not apply to hosted database.
-- LOCAL DRAFT ONLY. Install after the four AF10 lab migrations; before enabling Google.
-- Snapshot the Auth-owned initial provider, not mutable user_metadata or current AMR.
-- Unknown origin is restricted, not silently grandfathered. Verify production Auth
-- version and existing population before any hosted migration. No automatic rollout.
create table public.af10_release_account_origins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  initial_email boolean not null,
  first_admitted_at timestamptz
);
alter table public.af10_release_account_origins enable row level security;
revoke all on public.af10_release_account_origins from public,anon,authenticated,service_role;
-- Block concurrent inserts while installing the capture trigger and backfilling.
lock table auth.users in share row exclusive mode;
create function public.af10_release_capture_origin()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.af10_release_account_origins(user_id,initial_email)
 values (new.id,coalesce(new.raw_app_meta_data->>'provider'='email' and not new.is_anonymous,false));
 return new;
end; $$;
revoke all on function public.af10_release_capture_origin() from public,anon,authenticated,service_role;
create trigger af10_release_capture_origin after insert on auth.users
for each row execute function public.af10_release_capture_origin();
insert into public.af10_release_account_origins(user_id,initial_email)
select id,coalesce(raw_app_meta_data->>'provider'='email' and not is_anonymous,false)
from auth.users;

create or replace function public.af10_release_admit_session(p_user_id uuid, p_session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_user_id)
     or not exists (select 1 from public.af10_release_terms_acceptances a where a.user_id=p_user_id and a.terms_version='af10-terms-candidate-2026-11-28') then
    return false;
  end if;
  insert into public.af10_release_session_admissions(session_id,user_id) values (p_session_id,p_user_id)
  on conflict (session_id) do nothing;
  if not exists (select 1 from public.af10_release_session_admissions a
    where a.session_id=p_session_id and a.user_id=p_user_id and a.expires_at>now()) then return false; end if;
  -- Called within flow_finalize: durable account enrollment rolls back with it.
  update public.af10_release_account_origins set first_admitted_at=coalesce(first_admitted_at,now())
    where user_id=p_user_id;
  if not found then raise exception 'Account origin unavailable'; end if;
  return true;
end;
$$;
revoke all on function public.af10_release_admit_session(uuid,uuid) from public, anon, authenticated, service_role;
-- Admission invoked only by the SECURITY DEFINER finalize function.


create or replace function public.af10_release_character_admitted()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := auth.jwt();
  methods jsonb := claims->'amr';
  sid text := claims->>'session_id';
  uid uuid := auth.uid();
  oauth_used boolean;
  legacy_used boolean;
begin
  if uid is null or sid is null or sid !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or claims->>'role' is distinct from 'authenticated'
     or claims->>'is_anonymous' is distinct from 'false'
     or claims ? 'client_id'
     or jsonb_typeof(methods) is distinct from 'array' then return false; end if;
  if jsonb_array_length(methods)=0 then return false; end if;
  if exists (select 1 from jsonb_array_elements(methods) m
     where jsonb_typeof(m) is distinct from 'object' or jsonb_typeof(m->'method') is distinct from 'string'
        or m->>'method' not in ('oauth','password','otp','recovery','magiclink','email/signup','email_change','token_refresh','totp')) then return false; end if;
  select exists (select 1 from jsonb_array_elements(methods) m where m->>'method'='oauth'),
         exists (select 1 from jsonb_array_elements(methods) m where m->>'method' in ('password','otp','recovery','magiclink','email/signup','email_change'))
  into oauth_used,legacy_used;
  if oauth_used then
    return exists (select 1 from public.af10_release_session_admissions a join auth.sessions s on s.id=a.session_id and s.user_id=a.user_id
      where a.session_id=sid::uuid and a.user_id=uid and a.expires_at>now());
  end if;
  -- Recovery/password/OTP alone never upgrades a restricted account.
  return legacy_used and exists (select 1 from public.af10_release_account_origins a
    where a.user_id=uid and (a.initial_email or a.first_admitted_at is not null));
end;
$$;
revoke all on function public.af10_release_character_admitted() from public, anon, authenticated, service_role;
grant execute on function public.af10_release_character_admitted() to authenticated;
