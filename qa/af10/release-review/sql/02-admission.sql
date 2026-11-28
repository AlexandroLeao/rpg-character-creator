-- REVIEW ONLY: do not apply to hosted database.
-- AF-10 candidate: ONLY for a disposable database with consent-draft.sql.
-- No production migration. An admission means server verified CAPTCHA, terms,
-- provider exchange and exact session; this SQL alone does not verify CAPTCHA.
create table public.af10_release_session_admissions (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null default 'af10-terms-candidate-2026-11-28',
  admitted_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 day'),
  foreign key (user_id, terms_version)
    references public.af10_release_terms_acceptances(user_id, terms_version) on delete cascade,
  check (terms_version = 'af10-terms-candidate-2026-11-28'),
  check (expires_at > admitted_at)
);
alter table public.af10_release_session_admissions enable row level security;
revoke all on public.af10_release_session_admissions from public, anon, authenticated, service_role;
grant select on public.af10_release_session_admissions to service_role;

-- Backend only: the caller must obtain these IDs from the same verified token.
-- Do not trust IDs from a browser request. No renewal by repeating this call.
create function public.af10_release_admit_session(p_user_id uuid, p_session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_user_id)
     or not exists (select 1 from public.af10_release_terms_acceptances a where a.user_id=p_user_id and a.terms_version='af10-terms-candidate-2026-11-28') then
    return false;
  end if;
  insert into public.af10_release_session_admissions(session_id,user_id) values (p_session_id,p_user_id)
  on conflict (session_id) do nothing;
  return exists (select 1 from public.af10_release_session_admissions a
    where a.session_id=p_session_id and a.user_id=p_user_id and a.expires_at>now());
end;
$$;
revoke all on function public.af10_release_admit_session(uuid,uuid) from public, anon, authenticated, service_role;
-- Admission invoked only by the SECURITY DEFINER finalize function.

-- Evaluate signed JWT claims supplied by PostgREST (never user_metadata).
-- Unknown/malformed methods deny; OAuth anywhere in AMR requires admission.
-- Allowlisted existing methods must be checked against installed Auth in lab.
create function public.af10_release_character_admitted()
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
  return legacy_used;
end;
$$;
revoke all on function public.af10_release_character_admitted() from public, anon, authenticated, service_role;
grant execute on function public.af10_release_character_admitted() to authenticated;
-- Restrictive policy combines with the existing four permissive owner policies;
-- it cannot grant access to any other owner's record.
create policy af10_release_character_session_gate on public.characters as restrictive
  for all to authenticated using ((select public.af10_release_character_admitted()))
  with check ((select public.af10_release_character_admitted()));
