-- Roles, permission helpers and integrity guards.
-- Helpers live in the `private` schema, which is not exposed through the Data API.
-- They are SECURITY DEFINER so RLS policies can call them without recursive policy checks.

insert into public.roles (key, name, description) values
  ('admin',    'Admin',    'Full workshop access: users, customers, projects, settings and costs.'),
  ('employee', 'Employee', 'Works on assigned projects.'),
  ('client',   'Client',   'Views explicitly shared projects only.')
on conflict (key) do update
  set name = excluded.name, description = excluded.description;

grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Role checks for the current user
-- ---------------------------------------------------------------------------
create or replace function private.has_role(role_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = (select auth.uid())
      and r.key = role_key
      and p.is_active
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.has_role('admin'); $$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.has_role('admin') or private.has_role('employee'); $$;

-- ---------------------------------------------------------------------------
-- Project access for the current user
-- ---------------------------------------------------------------------------
create or replace function private.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('employee') and exists (
    select 1 from public.project_members pm
    where pm.project_id = target_project_id
      and pm.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_client_share(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('client') and exists (
    select 1 from public.client_shares cs
    join public.projects p on p.id = cs.project_id
    where cs.project_id = target_project_id
      and cs.client_id = (select auth.uid())
      and cs.revoked_at is null
      and (cs.expires_at is null or cs.expires_at > now())
      and p.deleted_at is null
  );
$$;

create or replace function private.can_view_project(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin()
      or private.is_project_member(target_project_id)
      or private.has_client_share(target_project_id);
$$;

create or replace function private.can_edit_project(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or (
    private.has_role('employee') and exists (
      select 1 from public.project_members pm
      where pm.project_id = target_project_id
        and pm.user_id = (select auth.uid())
        and pm.member_role in ('lead', 'designer')
    )
  );
$$;

-- Lookups used by policies on child tables.
create or replace function private.room_project_id(target_room_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select r.project_id from public.rooms r where r.id = target_room_id; $$;

create or replace function private.wall_project_id(target_wall_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.project_id
  from public.walls w
  join public.rooms r on r.id = w.room_id
  where w.id = target_wall_id;
$$;

-- Employees may see customers of projects they are assigned to.
create or replace function private.can_view_customer(target_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or (
    private.has_role('employee') and exists (
      select 1
      from public.projects p
      join public.project_members pm on pm.project_id = p.id
      where p.customer_id = target_customer_id
        and p.deleted_at is null
        and pm.user_id = (select auth.uid())
    )
  );
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Integrity guards
-- ---------------------------------------------------------------------------

-- Only staff can be project members; only clients can receive client shares.
create or replace function private.user_has_role(target_user_id uuid, role_keys text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = target_user_id and r.key = any (role_keys)
  );
$$;
revoke all on function private.user_has_role(uuid, text[]) from public, anon, authenticated;

create or replace function private.check_project_member_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.user_has_role(new.user_id, array['admin', 'employee']) then
    raise exception 'Project members must have the admin or employee role'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace trigger check_member_role
  before insert or update of user_id on public.project_members
  for each row execute function private.check_project_member_role();

create or replace function private.check_client_share_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.user_has_role(new.client_id, array['client']) then
    raise exception 'Projects can only be shared with users that have the client role'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace trigger check_share_role
  before insert or update of client_id on public.client_shares
  for each row execute function private.check_client_share_role();

-- Non-admins cannot change account status or email on profiles.
create or replace function private.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- auth.uid() is null for trusted server-side processes (service role, auth triggers).
  if (select auth.uid()) is not null and not private.is_admin() then
    if new.id <> old.id or new.email <> old.email or new.is_active <> old.is_active
       or new.created_at <> old.created_at then
      raise exception 'Not allowed to change protected profile fields'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger protect_profile_columns
  before update on public.profiles
  for each row execute function private.protect_profile_columns();

-- Employees can edit project details but not ownership, customer or deletion state.
create or replace function private.protect_project_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not private.is_admin() then
    if new.customer_id <> old.customer_id
       or new.code <> old.code
       or new.created_by is distinct from old.created_by
       or new.deleted_at is distinct from old.deleted_at
       or new.created_at <> old.created_at then
      raise exception 'Only admins can change the customer, code, owner or deletion state of a project'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger protect_project_columns
  before update on public.projects
  for each row execute function private.protect_project_columns();

-- Child rows cannot be moved to another parent (which could move them into another project).
create or replace function private.prevent_parent_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent_column text := tg_argv[0];
begin
  if to_jsonb(new) -> parent_column is distinct from to_jsonb(old) -> parent_column then
    raise exception '% cannot be changed', parent_column using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

do $$
declare
  pair text[];
begin
  foreach pair slice 1 in array array[
    array['rooms', 'project_id'],
    array['walls', 'room_id'],
    array['room_openings', 'wall_id'],
    array['room_obstacles', 'room_id'],
    array['project_versions', 'project_id'],
    array['project_members', 'project_id'],
    array['client_shares', 'project_id']
  ]
  loop
    execute format(
      'create or replace trigger prevent_parent_change before update on public.%I
         for each row execute function private.prevent_parent_change(%L)', pair[1], pair[2]);
  end loop;
end;
$$;

-- An obstacle attached to a wall must belong to the same room.
create or replace function private.check_obstacle_wall_room()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.wall_id is not null and not exists (
    select 1 from public.walls w where w.id = new.wall_id and w.room_id = new.room_id
  ) then
    raise exception 'Obstacle wall must belong to the same room' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace trigger check_obstacle_wall_room
  before insert or update of wall_id, room_id on public.room_obstacles
  for each row execute function private.check_obstacle_wall_room();
