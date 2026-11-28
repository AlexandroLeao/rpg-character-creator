-- EXPERIMENTAL ONLY. No production rollout; fictional terms version.
-- Server must validate actual identity, flow intent, and user acknowledgement separately.
create table public.af10_lab_terms_versions (
  version text primary key,
  created_at timestamptz not null default now()
);
insert into public.af10_lab_terms_versions(version) values ('af10-lab-v1');
create table public.af10_lab_terms_acceptances (
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null references public.af10_lab_terms_versions(version),
  accepted_at timestamptz not null default now(),
  primary key (user_id, terms_version)
);
alter table public.af10_lab_terms_versions enable row level security;
alter table public.af10_lab_terms_acceptances enable row level security;
revoke all on public.af10_lab_terms_versions, public.af10_lab_terms_acceptances from public, anon, authenticated, service_role;
grant select on public.af10_lab_terms_versions, public.af10_lab_terms_acceptances to service_role;
grant insert (user_id, terms_version) on public.af10_lab_terms_acceptances to service_role;
