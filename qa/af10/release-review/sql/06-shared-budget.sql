-- REVIEW ONLY: do not apply to hosted database.
-- REVIEW CANDIDATE ONLY: no hosted application or activation.
-- Independent authorization budget across workers, after successful CAPTCHA.
-- No IP addresses, tokens or identifying data stored. Fixed minute window.
-- 20 starts per minute is a conservative lab default, not a verified production quota.
create table public.af10_release_begin_budget (
  singleton boolean primary key default true check(singleton),
  window_started_at timestamptz not null,
  used integer not null check(used between 0 and 20)
);
alter table public.af10_release_begin_budget enable row level security;
revoke all on public.af10_release_begin_budget from public, anon, authenticated, service_role;
insert into public.af10_release_begin_budget(singleton,window_started_at,used) values(true,clock_timestamp(),0);
create function public.af10_release_consume_begin()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_started timestamptz;
  v_used integer;
  v_now timestamptz;
begin
  select window_started_at, used into v_started,v_used
    from public.af10_release_begin_budget where singleton for update;
  if not found then return false; end if;
  v_now := clock_timestamp();
  if v_now >= v_started + interval '60 seconds' then
    update public.af10_release_begin_budget set window_started_at=v_now,used=1 where singleton;
    return true;
  end if;
  if v_now < v_started or v_used >= 20 then return false; end if;
  update public.af10_release_begin_budget set used=v_used+1 where singleton;
  return true;
end;
$$;
revoke all on function public.af10_release_consume_begin() from public, anon, authenticated, service_role;
grant execute on function public.af10_release_consume_begin() to service_role;

-- REVIEW ONLY: do not apply to hosted database.
-- REVIEW CANDIDATE ONLY: no hosted application or activation.
-- Independent verification budget before Siteverify; does not charge authorization.
-- No IP addresses, tokens or identifying data stored. Fixed minute window.
-- 80 verification attempts per minute is a conservative lab default, not a verified production quota.
create table public.af10_release_verification_budget (
  singleton boolean primary key default true check(singleton),
  window_started_at timestamptz not null,
  used integer not null check(used between 0 and 80)
);
alter table public.af10_release_verification_budget enable row level security;
revoke all on public.af10_release_verification_budget from public, anon, authenticated, service_role;
insert into public.af10_release_verification_budget(singleton,window_started_at,used) values(true,clock_timestamp(),0);
create function public.af10_release_consume_verification()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_started timestamptz;
  v_used integer;
  v_now timestamptz;
begin
  select window_started_at, used into v_started,v_used
    from public.af10_release_verification_budget where singleton for update;
  if not found then return false; end if;
  -- Do not contact Siteverify or charge its budget while capacity is closed.
  -- Reserve rechecks under the shared advisory lock after CAPTCHA.
  if (select count(*) from public.af10_release_flows)>=24 then return false; end if;
  v_now := clock_timestamp();
  if v_now >= v_started + interval '60 seconds' then
    update public.af10_release_verification_budget set window_started_at=v_now,used=1 where singleton;
    return true;
  end if;
  if v_now < v_started or v_used >= 80 then return false; end if;
  update public.af10_release_verification_budget set used=v_used+1 where singleton;
  return true;
end;
$$;
revoke all on function public.af10_release_consume_verification() from public, anon, authenticated, service_role;
grant execute on function public.af10_release_consume_verification() to service_role;
