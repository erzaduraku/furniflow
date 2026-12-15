-- Row Level Security. No policies are granted to `anon`: every table requires a signed-in user.

create or replace function private.can_view_profile(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_profile_id = (select auth.uid())
      or private.is_admin()
      or (
        private.has_role('employee') and exists (
          select 1
          from public.project_members mine
          join public.project_members theirs on theirs.project_id = mine.project_id
          where mine.user_id = (select auth.uid())
            and theirs.user_id = target_profile_id
        )
      );
$$;
revoke all on function private.can_view_profile(uuid) from public, anon;
grant execute on function private.can_view_profile(uuid) to authenticated;

-- Enable RLS and remove anonymous access on every application table.
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'roles', 'user_roles', 'customers', 'projects', 'project_financials',
    'project_members', 'project_versions', 'rooms', 'walls', 'room_openings',
    'room_obstacles', 'client_shares', 'audit_logs'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end;
$$;

-- Audit logs are written only by SECURITY DEFINER triggers.
revoke insert, update, delete, truncate on public.audit_logs from authenticated;
-- Roles are reference data managed by migrations.
revoke insert, update, delete, truncate on public.roles from authenticated;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles: select visible" on public.profiles
  for select to authenticated
  using (private.can_view_profile(id));

create policy "profiles: update own or admin" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));
-- Profiles are created by the auth trigger and removed with the auth user: no insert/delete policies.

-- ---------------------------------------------------------------------------
-- roles / user_roles
-- ---------------------------------------------------------------------------
create policy "roles: select" on public.roles
  for select to authenticated
  using (true);

create policy "user_roles: select own or admin" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

-- Admins assign and remove roles for other users only; nobody can change their own roles.
create policy "user_roles: admin insert for others" on public.user_roles
  for insert to authenticated
  with check ((select private.is_admin()) and user_id <> (select auth.uid()));

create policy "user_roles: admin delete for others" on public.user_roles
  for delete to authenticated
  using ((select private.is_admin()) and user_id <> (select auth.uid()));
-- No update policy: change a role by deleting and inserting.

-- ---------------------------------------------------------------------------
-- customers
-- ---------------------------------------------------------------------------
create policy "customers: select" on public.customers
  for select to authenticated
  using ((select private.is_admin()) or (deleted_at is null and private.can_view_customer(id)));

create policy "customers: admin insert" on public.customers
  for insert to authenticated
  with check ((select private.is_admin()));

create policy "customers: admin update" on public.customers
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "customers: admin delete" on public.customers
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
create policy "projects: select" on public.projects
  for select to authenticated
  using ((select private.is_admin()) or (deleted_at is null and private.can_view_project(id)));

create policy "projects: admin insert" on public.projects
  for insert to authenticated
  with check ((select private.is_admin()));

create policy "projects: editors update" on public.projects
  for update to authenticated
  using (private.can_edit_project(id))
  with check (private.can_edit_project(id));

create policy "projects: admin delete" on public.projects
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- project_financials: admins only
-- ---------------------------------------------------------------------------
create policy "project_financials: admin all" on public.project_financials
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- project_members
-- ---------------------------------------------------------------------------
create policy "project_members: select" on public.project_members
  for select to authenticated
  using ((select private.is_admin()) or private.is_project_member(project_id));

create policy "project_members: admin insert" on public.project_members
  for insert to authenticated
  with check ((select private.is_admin()));

create policy "project_members: admin update" on public.project_members
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "project_members: admin delete" on public.project_members
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- project_versions: editors create, admins change history
-- ---------------------------------------------------------------------------
create policy "project_versions: select" on public.project_versions
  for select to authenticated
  using (private.can_view_project(project_id));

create policy "project_versions: editors insert" on public.project_versions
  for insert to authenticated
  with check (private.can_edit_project(project_id));

create policy "project_versions: admin update" on public.project_versions
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "project_versions: admin delete" on public.project_versions
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- rooms
-- ---------------------------------------------------------------------------
create policy "rooms: select" on public.rooms
  for select to authenticated
  using (
    private.can_view_project(project_id)
    and (deleted_at is null or (select private.is_admin()))
  );

create policy "rooms: editors insert" on public.rooms
  for insert to authenticated
  with check (private.can_edit_project(project_id));

create policy "rooms: editors update" on public.rooms
  for update to authenticated
  using (private.can_edit_project(project_id))
  with check (private.can_edit_project(project_id));

create policy "rooms: admin delete" on public.rooms
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- walls, room_openings, room_obstacles: follow the project of their room
-- ---------------------------------------------------------------------------
create policy "walls: select" on public.walls
  for select to authenticated
  using (private.can_view_project(private.room_project_id(room_id)));

create policy "walls: editors write" on public.walls
  for all to authenticated
  using (private.can_edit_project(private.room_project_id(room_id)))
  with check (private.can_edit_project(private.room_project_id(room_id)));

create policy "room_openings: select" on public.room_openings
  for select to authenticated
  using (private.can_view_project(private.wall_project_id(wall_id)));

create policy "room_openings: editors write" on public.room_openings
  for all to authenticated
  using (private.can_edit_project(private.wall_project_id(wall_id)))
  with check (private.can_edit_project(private.wall_project_id(wall_id)));

create policy "room_obstacles: select" on public.room_obstacles
  for select to authenticated
  using (private.can_view_project(private.room_project_id(room_id)));

create policy "room_obstacles: editors write" on public.room_obstacles
  for all to authenticated
  using (private.can_edit_project(private.room_project_id(room_id)))
  with check (private.can_edit_project(private.room_project_id(room_id)));

-- ---------------------------------------------------------------------------
-- client_shares
-- ---------------------------------------------------------------------------
create policy "client_shares: select" on public.client_shares
  for select to authenticated
  using (
    client_id = (select auth.uid())
    or (select private.is_admin())
    or private.is_project_member(project_id)
  );

create policy "client_shares: admin insert" on public.client_shares
  for insert to authenticated
  with check ((select private.is_admin()));

create policy "client_shares: admin update" on public.client_shares
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "client_shares: admin delete" on public.client_shares
  for delete to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- audit_logs: admins read
-- ---------------------------------------------------------------------------
create policy "audit_logs: admin select" on public.audit_logs
  for select to authenticated
  using ((select private.is_admin()));
