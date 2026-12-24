-- Public "Try it now" box: a real check for visitors who are not signed in,
-- against a fixed copy of the demo team's five approved sources. The app server
-- calls take_public_quota(who) before every public check, where who is the
-- SHA-256 of the visitor's IP address and a server-side secret salt (no raw IP
-- is stored), and calls Amazon Nova only when it returns 'ok'.
--
-- This budget is separate from take_check_quota (20261216091000): a visitor can
-- never spend a signed-in user's checks or the app's 3,000-call monthly Nova
-- cap. The feature is public on purpose, so anon may call this function; called
-- directly it only spends the public budget, calls no model and reads no team
-- data. Limits (UTC): 20 checks per visitor per day, 1,500 public checks per
-- month (one Nova call each). Change them only by a new migration.
--
-- Same pattern as the signed-in quota: the counters live in the private schema,
-- which the Data API does not serve, and only this function writes them. An
-- advisory lock serialises the read-decide-write.
create table private.public_try_daily (
  visitor text not null check (visitor ~ '^[0-9a-f]{64}$'),
  day     date not null,
  checks  integer not null default 0,
  primary key (visitor, day)
);
create table private.public_try_monthly (
  month  date primary key,
  checks integer not null default 0
);
create function public.take_public_quota(who text) returns text
  language plpgsql security definer set search_path = ''
  as $$
declare
  today date := (now() at time zone 'utc')::date;
  this_month date := date_trunc('month', now() at time zone 'utc')::date;
  used_day integer;
  used_month integer;
begin
  if who is null or who !~ '^[0-9a-f]{64}$' then
    return 'error';
  end if;
  perform pg_advisory_xact_lock(hashtext('cts_public_try'));
  select d.checks into used_day from private.public_try_daily d where d.visitor = who and d.day = today;
  select mo.checks into used_month from private.public_try_monthly mo where mo.month = this_month;
  if coalesce(used_day, 0) + 1 > 20 then
    return 'visitor_daily_limit';
  end if;
  if coalesce(used_month, 0) + 1 > 1500 then
    return 'public_monthly_cap';
  end if;
  insert into private.public_try_daily (visitor, day, checks) values (who, today, 1)
    on conflict (visitor, day) do update set checks = private.public_try_daily.checks + 1;
  insert into private.public_try_monthly (month, checks) values (this_month, 1)
    on conflict (month) do update set checks = private.public_try_monthly.checks + 1;
  -- keep at most a week of per-visitor rows
  delete from private.public_try_daily d where d.day < today - 7;
  return 'ok';
end
$$;
revoke execute on function public.take_public_quota(text) from public;
grant execute on function public.take_public_quota(text) to anon, authenticated;
