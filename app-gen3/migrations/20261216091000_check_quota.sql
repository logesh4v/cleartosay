-- FIX-ROUND-2 (JUDGE-SOL-1 M5): a per-account daily check quota and a hard
-- monthly cap on Amazon Nova calls. The app server calls take_check_quota()
-- with the user's own JWT BEFORE every /api/check and /api/receipt, and calls
-- Nova only when it returns 'ok'.
--
-- The cost of one check is computed here, not passed in: 1 Nova call for the
-- draft plus 1 per source of the team (NovaExtractor.prepare marks each
-- distinct text once). A caller cannot shrink it. Calling the function
-- directly only spends the caller's own quota.
--
-- Limits (UTC): 100 checks per account per day; 3000 Nova calls per month
-- for the whole app. Change them only by a new migration.
--
-- The counters live in the private schema: the Data API does not serve it and
-- authenticated users get no grant on the tables, so only this function
-- writes them. An advisory lock serialises the read-decide-write.

create table private.usage_daily (
  user_id text not null,
  day     date not null,
  checks  integer not null default 0,
  primary key (user_id, day)
);

create table private.usage_monthly (
  month      date primary key,
  nova_calls integer not null default 0
);

create function public.take_check_quota(team uuid) returns text
  language plpgsql security definer set search_path = ''
  as $$
declare
  uid text := (select auth.uid());
  today date := (now() at time zone 'utc')::date;
  this_month date := date_trunc('month', now() at time zone 'utc')::date;
  calls integer;
  used_checks integer;
  used_calls integer;
begin
  if uid is null then
    return 'sign_in';
  end if;
  if not exists (select 1 from public.memberships m where m.team_id = team and m.user_id = uid) then
    return 'not_member';
  end if;
  calls := 1 + (select count(*) from public.sources s where s.team_id = team);
  perform pg_advisory_xact_lock(hashtext('cts_check_quota'));
  select d.checks into used_checks from private.usage_daily d where d.user_id = uid and d.day = today;
  select mo.nova_calls into used_calls from private.usage_monthly mo where mo.month = this_month;
  if coalesce(used_checks, 0) + 1 > 100 then
    return 'account_daily_limit';
  end if;
  if coalesce(used_calls, 0) + calls > 3000 then
    return 'monthly_nova_cap';
  end if;
  insert into private.usage_daily (user_id, day, checks) values (uid, today, 1)
    on conflict (user_id, day) do update set checks = private.usage_daily.checks + 1;
  insert into private.usage_monthly (month, nova_calls) values (this_month, calls)
    on conflict (month) do update set nova_calls = private.usage_monthly.nova_calls + calls;
  return 'ok';
end
$$;
revoke execute on function public.take_check_quota(uuid) from public, anon;
grant execute on function public.take_check_quota(uuid) to authenticated;
