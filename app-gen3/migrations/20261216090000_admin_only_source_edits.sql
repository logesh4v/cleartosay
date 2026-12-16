-- FIX-ROUND-2 (JUDGE-SOL-1 M4): only a team's owner or admin may add or remove
-- approved sources and declared names. Every member can still read them and
-- check drafts against them. Approver and author roles are read-only here.
--
-- Same pattern as private.my_team_ids(): a SECURITY DEFINER helper in the
-- private schema (not served by the Data API) so the policy does not recurse
-- through the memberships policy.

create function private.my_admin_team_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select team_id from public.memberships
        where user_id = (select auth.uid()) and role in ('owner', 'admin') $$;
grant execute on function private.my_admin_team_ids() to authenticated;

drop policy "sources_insert_member" on public.sources;
drop policy "sources_delete_member" on public.sources;
drop policy "entities_insert_member" on public.entities;
drop policy "entities_delete_member" on public.entities;

create policy "sources_insert_admin" on public.sources for insert
  to authenticated with check (team_id in (select private.my_admin_team_ids()) and approved_by = (select auth.uid()));
create policy "sources_delete_admin" on public.sources for delete
  to authenticated using (team_id in (select private.my_admin_team_ids()));

create policy "entities_insert_admin" on public.entities for insert
  to authenticated with check (team_id in (select private.my_admin_team_ids()));
create policy "entities_delete_admin" on public.entities for delete
  to authenticated using (team_id in (select private.my_admin_team_ids()));
