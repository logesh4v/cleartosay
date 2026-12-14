-- ClearToSay team data on the Amplify Gen 3 managed Postgres.
--
-- TEAM BOUNDARY: every tenant row carries team_id, and every policy admits a
-- row only when the signed-in user (auth.uid()) holds a membership in that
-- team. The membership lookup runs through a SECURITY DEFINER helper in a
-- private schema (the Data API does not serve it), the skill's pattern for
-- "members who see each other" (a policy on memberships that reads
-- memberships would recurse). anon gets no grant on any table.

create schema private;

create table public.teams (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 100),
  event_id   text not null default 'E_MAR',
  created_by text not null references auth."user"(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index teams_created_by_idx on public.teams (created_by);

create table public.memberships (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id text not null references auth."user"(id) on delete cascade,
  role    text not null check (role in ('owner', 'admin', 'approver', 'author')),
  primary key (team_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

-- An approved source line. lifecycle carries the admin's "this is a
-- correction" flag (verifier SourceInput.lifecycle).
create table public.sources (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams(id) on delete cascade,
  text        text not null check (length(text) between 1 and 2000),
  lifecycle   text not null default 'active' check (lifecycle in ('active', 'correction')),
  approved    boolean not null default true,
  approved_by text not null default auth.uid(),
  approved_at timestamptz not null default now()
);
create index sources_team_idx on public.sources (team_id);

-- A declared name: proper name (becomes a verifier alias) or ordinary word,
-- and singular/plural (verifier policy.entityNumber).
create table public.entities (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.teams(id) on delete cascade,
  canonical  text not null check (length(canonical) between 1 and 200),
  proper     boolean not null default true,
  number     text check (number in ('sg', 'pl')),
  created_at timestamptz not null default now()
);
create index entities_team_idx on public.entities (team_id);

-- The caller's team ids.
create function private.my_team_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select team_id from public.memberships where user_id = (select auth.uid()) $$;
grant usage on schema private to authenticated;
grant execute on function private.my_team_ids() to authenticated;

alter table public.teams enable row level security;
alter table public.memberships enable row level security;
alter table public.sources enable row level security;
alter table public.entities enable row level security;

create policy "teams_select_member" on public.teams for select
  to authenticated using (id in (select private.my_team_ids()));

create policy "memberships_select_member" on public.memberships for select
  to authenticated using (team_id in (select private.my_team_ids()));

create policy "sources_select_member" on public.sources for select
  to authenticated using (team_id in (select private.my_team_ids()));
create policy "sources_insert_member" on public.sources for insert
  to authenticated with check (team_id in (select private.my_team_ids()) and approved_by = (select auth.uid()));
create policy "sources_delete_member" on public.sources for delete
  to authenticated using (team_id in (select private.my_team_ids()));

create policy "entities_select_member" on public.entities for select
  to authenticated using (team_id in (select private.my_team_ids()));
create policy "entities_insert_member" on public.entities for insert
  to authenticated with check (team_id in (select private.my_team_ids()));
create policy "entities_delete_member" on public.entities for delete
  to authenticated using (team_id in (select private.my_team_ids()));

grant select on public.teams to authenticated;
grant select on public.memberships to authenticated;
grant select, insert, delete on public.sources to authenticated;
grant select, insert, delete on public.entities to authenticated;

-- Create a team and make the caller its owner, in one step. Teams and
-- memberships have no insert policy, so this is the only way to make one.
create function public.create_team(team_name text) returns uuid
  language plpgsql security definer set search_path = ''
  as $$
declare
  uid text := (select auth.uid());
  tid uuid;
begin
  if uid is null then
    raise exception 'sign in first';
  end if;
  if team_name is null or length(trim(team_name)) = 0 or length(team_name) > 100 then
    raise exception 'team name must be 1 to 100 characters';
  end if;
  insert into public.teams (name, created_by) values (trim(team_name), uid) returning id into tid;
  insert into public.memberships (team_id, user_id, role) values (tid, uid, 'owner');
  return tid;
end
$$;
revoke execute on function public.create_team(text) from public, anon;
grant execute on function public.create_team(text) to authenticated;
