-- Multi-tenant, part 1: several firms ("organizations") share the app, and each one sees only its own data.
--
--   * Staff belong to exactly one firm (`profiles.organization_id`). `private.is_admin()` now means "admin of my own firm".
--   * Clients belong to no firm: they only see the projects shared with them, as before.
--   * Customers, projects, catalogs, prices and settings carry `organization_id`; everything below a project follows it.
--   * Everything that exists today goes to the first firm.
--   * The app needs no change: `organization_id` is filled in by the database and RLS filters every query.

-- =============================================================================================== firms

create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();

alter table public.organizations enable row level security;
revoke all on public.organizations from anon, authenticated;
grant select on public.organizations to authenticated;

-- The first firm. The fixed id lets the new columns below fill existing rows without firing any update trigger.
insert into public.organizations (id, name)
values ('00000000-0000-4000-8000-000000000001',
        coalesce((select nullif(btrim(s.company_name), '') from public.workshop_settings s limit 1), 'Firma 1'));

-- Null for clients and for accounts without a role.
alter table public.profiles add column organization_id uuid references public.organizations (id) on delete restrict;
create index profiles_organization_id_idx on public.profiles (organization_id);

-- Staff, and former staff whose name is still part of the history. Without a role the firm gives no access.
update public.profiles p set organization_id = '00000000-0000-4000-8000-000000000001'
where exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id
              where ur.user_id = p.id and r.key in ('admin', 'employee'))
   or (not exists (select 1 from public.user_roles ur where ur.user_id = p.id) and (
         exists (select 1 from public.project_members pm where pm.user_id = p.id)
         or exists (select 1 from public.projects pr where p.id in (pr.assigned_to, pr.created_by))
         or exists (select 1 from public.customers c where c.created_by = p.id)
         or exists (select 1 from public.quotations q where q.created_by = p.id)));

create function private.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select p.organization_id from public.profiles p where p.id = (select auth.uid()) and p.is_active; $$;

create policy "organizations: own firm select" on public.organizations
  for select to authenticated using (id = (select private.current_org_id()));

do $$
declare
  t text;
begin
  foreach t in array array['customers', 'projects', 'workshop_settings', 'materials', 'hardware_items', 'catalog_prices',
    'supplier_price_lists'] loop
    execute format('alter table public.%I add column organization_id uuid not null
      default ''00000000-0000-4000-8000-000000000001'' references public.organizations (id) on delete restrict', t);
    execute format('alter table public.%I alter column organization_id set default private.current_org_id()', t);
    execute format('create index %I on public.%I (organization_id)', t || '_organization_id_idx', t);
  end loop;
end;
$$;

-- No foreign key: audit history must outlive what it describes.
alter table public.audit_logs add column organization_id uuid default '00000000-0000-4000-8000-000000000001';
alter table public.audit_logs alter column organization_id drop default;
create index audit_logs_organization_id_idx on public.audit_logs (organization_id, created_at desc);

-- =============================================================================================== unique per firm

drop index public.customers_email_active_key;
create unique index customers_email_active_key
  on public.customers (organization_id, lower(email)) where deleted_at is null and email is not null;

drop index public.supplier_price_lists_one_active;
create unique index supplier_price_lists_one_active on public.supplier_price_lists (organization_id) where active;

alter table public.workshop_settings drop constraint workshop_settings_singleton_key;
alter table public.workshop_settings add constraint workshop_settings_organization_key unique (organization_id);

-- Catalog ids are written in cabinet configurations (`punetoria:*`), so every firm may have its own row for the same id.
alter table public.catalog_prices
  drop constraint catalog_prices_material_id_fkey,
  drop constraint catalog_prices_hardware_id_fkey;
alter table public.materials drop constraint materials_pkey, add primary key (organization_id, id);
alter table public.hardware_items drop constraint hardware_items_pkey, add primary key (organization_id, id);
alter table public.catalog_prices
  add constraint catalog_prices_material_id_fkey foreign key (organization_id, material_id)
    references public.materials (organization_id, id) on delete cascade,
  add constraint catalog_prices_hardware_id_fkey foreign key (organization_id, hardware_id)
    references public.hardware_items (organization_id, id) on delete cascade;
drop index public.catalog_prices_material_unit_key;
drop index public.catalog_prices_hardware_unit_key;
create unique index catalog_prices_material_unit_key
  on public.catalog_prices (organization_id, material_id, unit) where material_id is not null;
create unique index catalog_prices_hardware_unit_key
  on public.catalog_prices (organization_id, hardware_id, unit) where hardware_id is not null;

-- =============================================================================================== role checks

-- Staff roles only count inside a firm.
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
      and (r.key = 'client' or p.organization_id is not null)
  );
$$;

create function private.is_colleague(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = target_user_id and p.organization_id = private.current_org_id());
$$;

create function private.org_project_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$ select p.id from public.projects p where p.organization_id = private.current_org_id(); $$;

create function private.org_quotation_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select q.id from public.quotations q join public.projects p on p.id = q.project_id
  where p.organization_id = private.current_org_id();
$$;

-- Projects an employee works on or a client has an active share of. One set per query instead of a check per row.
create function private.my_project_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select pm.project_id from public.project_members pm join public.projects p on p.id = pm.project_id
  where pm.user_id = (select auth.uid()) and p.organization_id = private.current_org_id() and (select private.has_role('employee'))
  union
  select cs.project_id from public.client_shares cs join public.projects p on p.id = cs.project_id
  where cs.client_id = (select auth.uid()) and cs.revoked_at is null and (cs.expires_at is null or cs.expires_at > now())
    and p.deleted_at is null and (select private.has_role('client'));
$$;

create function private.org_order_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select o.id from public.production_orders o join public.projects p on p.id = o.project_id
  where p.organization_id = private.current_org_id();
$$;

-- The firm's staff and the clients it shared a project with.
create function private.org_user_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from public.profiles u where u.organization_id = private.current_org_id()
  union
  select cs.client_id from public.client_shares cs join public.projects p on p.id = cs.project_id
  where p.organization_id = private.current_org_id();
$$;

create function private.is_project_admin(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() and exists (
    select 1 from public.projects p where p.id = target_project_id and p.organization_id = private.current_org_id()
  );
$$;

-- =============================================================================================== project access

create or replace function private.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('employee') and exists (
    select 1 from public.project_members pm
    join public.projects p on p.id = pm.project_id
    where pm.project_id = target_project_id
      and pm.user_id = (select auth.uid())
      and p.organization_id = private.current_org_id()
  );
$$;

create or replace function private.can_view_project(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_project_admin(target_project_id)
      or private.is_project_member(target_project_id)
      or private.has_client_share(target_project_id);
$$;

create or replace function private.can_view_project_internal(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.is_project_admin(target_project_id) or private.is_project_member(target_project_id); $$;

create or replace function private.can_edit_project(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_project_admin(target_project_id) or (
    private.has_role('employee') and exists (
      select 1 from public.project_members pm
      join public.projects p on p.id = pm.project_id
      where pm.project_id = target_project_id
        and pm.user_id = (select auth.uid())
        and pm.member_role in ('lead', 'designer')
        and p.organization_id = private.current_org_id()
    )
  );
$$;

create or replace function private.can_manage_production(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.can_edit_project(target_project_id); $$;

create or replace function private.can_view_production_order(target_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and exists (
    select 1 from public.production_orders o
    join public.projects p on p.id = o.project_id
    where o.id = target_order_id and p.organization_id = private.current_org_id() and (
      private.is_admin()
      or private.is_project_member(o.project_id)
      or o.assigned_to = (select auth.uid())
      or private.has_production_assignment(o.id)
    )
  );
$$;

create or replace function private.can_view_quotation(target_quotation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.quotations q
    where q.id = target_quotation_id and (
      private.is_project_admin(q.project_id)
      or (q.shared_with_client
          and q.archived_at is null
          and q.status in ('sent', 'viewed', 'accepted', 'rejected', 'expired')
          and private.has_client_share(q.project_id))
    )
  );
$$;

create or replace function private.can_view_customer(target_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.customers c where c.id = target_customer_id and c.organization_id = private.current_org_id())
    and (private.is_admin() or (
      private.has_role('employee') and exists (
        select 1
        from public.projects p
        join public.project_members pm on pm.project_id = p.id
        where p.customer_id = target_customer_id
          and p.deleted_at is null
          and pm.user_id = (select auth.uid())
      )
    ));
$$;

-- Admins see their own staff and the clients their firm shared a project with.
create or replace function private.can_view_profile(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_profile_id = (select auth.uid())
      or (private.is_admin() and (
        private.is_colleague(target_profile_id)
        or exists (
          select 1 from public.client_shares cs join public.projects p on p.id = cs.project_id
          where cs.client_id = target_profile_id and p.organization_id = private.current_org_id()
        )
      ))
      or (
        private.has_role('employee') and exists (
          select 1
          from public.project_members mine
          join public.project_members theirs on theirs.project_id = mine.project_id
          join public.projects p on p.id = mine.project_id
          where mine.user_id = (select auth.uid())
            and theirs.user_id = target_profile_id
            and p.organization_id = private.current_org_id()
        )
      );
$$;

revoke all on function private.current_org_id(), private.is_colleague(uuid), private.org_project_ids(),
  private.my_project_ids(), private.org_quotation_ids(), private.org_order_ids(), private.org_user_ids(), private.is_project_admin(uuid) from public, anon;
grant execute on function private.current_org_id(), private.is_colleague(uuid), private.org_project_ids(),
  private.my_project_ids(), private.org_quotation_ids(), private.org_order_ids(), private.org_user_ids(), private.is_project_admin(uuid) to authenticated;

-- =============================================================================================== integrity guards

-- A project always belongs to the firm of its customer. Runs before the other `check_*` triggers (alphabetical order).
create function private.assign_project_organization()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer_org uuid;
begin
  select c.organization_id into customer_org from public.customers c where c.id = new.customer_id;
  if tg_op = 'INSERT' then
    new.organization_id := coalesce(customer_org, new.organization_id);
  elsif customer_org is distinct from new.organization_id then
    raise exception 'The customer belongs to another firm' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger assign_organization
  before insert or update of customer_id, organization_id on public.projects
  for each row execute function private.assign_project_organization();

-- Staff roles need a firm first. An `after` trigger, so RLS answers first for users who may not assign roles at all.
create function private.check_staff_organization()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.roles r where r.id = new.role_id and r.key in ('admin', 'employee'))
     and not exists (select 1 from public.profiles p where p.id = new.user_id and p.organization_id is not null) then
    raise exception 'Staff must belong to a firm: set profiles.organization_id first' using errcode = 'check_violation';
  end if;
  return null;
end;
$$;
create trigger check_staff_organization after insert or update on public.user_roles
  for each row execute function private.check_staff_organization();

-- An appointment notifies its assignee, so it must be someone of the project's firm.
create function private.check_appointment_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee is null or (tg_op = 'UPDATE' and new.assignee is not distinct from old.assignee) then
    return new;
  end if;
  if not exists (select 1 from public.projects p join public.profiles u on u.organization_id = p.organization_id
                 where p.id = new.project_id and u.id = new.assignee) then
    raise exception 'The assignee must belong to the firm of the project' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger check_assignee before insert or update of assignee on public.project_appointments
  for each row execute function private.check_appointment_assignee();

-- Every firm has its own settings row.
create function private.create_organization_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.workshop_settings (organization_id, company_name) values (new.id, new.name);
  return null;
end;
$$;
create trigger create_settings after insert on public.organizations
  for each row execute function private.create_organization_settings();

revoke all on function private.assign_project_organization(), private.check_staff_organization(),
  private.check_appointment_assignee(), private.create_organization_settings() from public, anon, authenticated;

create or replace function private.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- auth.uid() is null for trusted server-side processes (service role, auth triggers).
  if (select auth.uid()) is not null then
    if new.organization_id is distinct from old.organization_id then
      raise exception 'Not allowed to change the firm of a user' using errcode = 'insufficient_privilege';
    end if;
    if not private.is_admin() and (new.id <> old.id or new.email <> old.email or new.is_active <> old.is_active
       or new.created_at <> old.created_at) then
      raise exception 'Not allowed to change protected profile fields'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.check_project_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.assigned_to is not distinct from old.assigned_to then
    return new;
  end if;
  if new.assigned_to is not null and (
    not private.user_has_role(new.assigned_to, array['admin', 'employee'])
    or not exists (select 1 from public.profiles p
                   where p.id = new.assigned_to and p.is_active and p.organization_id = new.organization_id)
  ) then
    raise exception 'Projects can only be assigned to active workshop staff'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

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
  if not exists (select 1 from public.projects p join public.profiles u on u.organization_id = p.organization_id
                 where p.id = new.project_id and u.id = new.user_id) then
    raise exception 'Project members must belong to the firm of the project' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function private.is_authorized_assignee(target_user_id uuid, target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles u join public.projects p on p.organization_id = u.organization_id
                 where u.id = target_user_id and u.is_active and p.id = target_project_id)
     and (private.user_has_role(target_user_id, array['admin'])
          or (private.user_has_role(target_user_id, array['employee'])
              and exists (select 1 from public.project_members pm where pm.project_id = target_project_id and pm.user_id = target_user_id)));
$$;

-- =============================================================================================== policies

-- Restrictive policies are ANDed with the existing ones and run first: whatever those allow, a row of another firm stays
-- out, and the slower per-row checks only run for the rows that are left.
do $$
declare
  t text;
begin
  -- Rows that carry the firm themselves.
  foreach t in array array['customers', 'workshop_settings', 'materials', 'hardware_items', 'catalog_prices',
    'supplier_price_lists', 'audit_logs'] loop
    execute format('create policy "%s: own firm" on public.%I as restrictive for all to authenticated
      using (organization_id = (select private.current_org_id()))
      with check (organization_id = (select private.current_org_id()))', t, t);
  end loop;
  -- Staff-only rows of a project.
  foreach t in array array['project_financials', 'project_internals', 'project_invitations', 'project_members',
    'project_payments', 'project_appointments', 'preproduction_checks', 'rooms', 'furniture_items', 'countertops',
    'manufacturing_snapshots', 'production_orders', 'walkin_films'] loop
    execute format('create policy "%s: own firm" on public.%I as restrictive for all to authenticated
      using (project_id in (select private.org_project_ids()))
      with check (project_id in (select private.org_project_ids()))', t, t);
  end loop;
  -- Project rows that clients read too.
  foreach t in array array['project_versions', 'design_reviews', 'design_approvals', 'change_requests', 'project_renders',
    'room_objects', 'quotation_client_responses'] loop
    execute format('create policy "%s: own firm or shared" on public.%I as restrictive for all to authenticated
      using (project_id in (select private.org_project_ids()) or project_id in (select private.my_project_ids()))
      with check (project_id in (select private.org_project_ids()) or project_id in (select private.my_project_ids()))', t, t);
  end loop;
  -- Staff-only rows of a production order.
  foreach t in array array['production_tasks', 'production_events', 'installations'] loop
    execute format('create policy "%s: own firm" on public.%I as restrictive for all to authenticated
      using (production_order_id in (select private.org_order_ids()))
      with check (production_order_id in (select private.org_order_ids()))', t, t);
  end loop;
  -- Staff-only rows of a quotation.
  foreach t in array array['quotation_internals', 'quotation_item_costs', 'quotation_events'] loop
    execute format('create policy "%s: own firm" on public.%I as restrictive for all to authenticated
      using (quotation_id in (select private.org_quotation_ids()))
      with check (quotation_id in (select private.org_quotation_ids()))', t, t);
  end loop;
end;
$$;

-- The subquery runs with the caller's RLS on supplier_price_lists.
create policy "supplier_price_items: own firm" on public.supplier_price_items as restrictive for all to authenticated
  using (list_id in (select l.id from public.supplier_price_lists l))
  with check (list_id in (select l.id from public.supplier_price_lists l));

create policy "client_shares: own firm or own share" on public.client_shares as restrictive for select to authenticated
  using (client_id = (select auth.uid()) or project_id in (select private.org_project_ids()));
create policy "profiles: own firm or self" on public.profiles as restrictive for select to authenticated
  using (id = (select auth.uid()) or id in (select private.org_user_ids()));
create policy "user_roles: own firm or self" on public.user_roles as restrictive for select to authenticated
  using (user_id = (select auth.uid()) or user_id in (select private.org_user_ids()));

-- Tables that clients read too: the admin part of each policy is limited to the admin's own firm.
alter policy "projects: select" on public.projects
  using (((select private.is_admin()) and organization_id = (select private.current_org_id()))
         or (deleted_at is null and id in (select private.my_project_ids())));
alter policy "projects: admin insert" on public.projects
  with check ((select private.is_admin()) and organization_id = (select private.current_org_id()));
alter policy "projects: editors update" on public.projects
  using (private.can_edit_project(id))
  with check (private.can_edit_project(id) and organization_id = (select private.current_org_id()));
alter policy "projects: admin delete" on public.projects
  using ((select private.is_admin()) and organization_id = (select private.current_org_id()));

alter policy "project_versions: admin update" on public.project_versions
  using ((select private.is_admin()) and project_id in (select private.org_project_ids()))
  with check ((select private.is_admin()) and project_id in (select private.org_project_ids()));
alter policy "project_versions: admin delete" on public.project_versions
  using ((select private.is_admin()) and project_id in (select private.org_project_ids()));

alter policy "client_shares: select" on public.client_shares
  using (client_id = (select auth.uid())
         or ((select private.is_admin()) and project_id in (select private.org_project_ids()))
         or private.is_project_member(project_id));
alter policy "client_shares: admin insert" on public.client_shares
  with check ((select private.is_admin()) and project_id in (select private.org_project_ids()));
alter policy "client_shares: admin update" on public.client_shares
  using ((select private.is_admin()) and project_id in (select private.org_project_ids()))
  with check ((select private.is_admin()) and project_id in (select private.org_project_ids()));
alter policy "client_shares: admin delete" on public.client_shares
  using ((select private.is_admin()) and project_id in (select private.org_project_ids()));

alter policy "quotations: admins or shared clients select" on public.quotations
  using (((select private.is_admin()) and project_id in (select private.org_project_ids()))
         or (project_id in (select private.my_project_ids()) and private.can_view_quotation(id)));
alter policy "quotations: admins insert" on public.quotations
  with check ((select private.is_admin()) and created_by = (select auth.uid()) and project_id in (select private.org_project_ids()));
alter policy "quotations: admins update" on public.quotations
  using ((select private.is_admin()) and project_id in (select private.org_project_ids()))
  with check ((select private.is_admin()) and project_id in (select private.org_project_ids()));
alter policy "quotations: admins delete drafts" on public.quotations
  using ((select private.is_admin()) and status = 'draft' and project_id in (select private.org_project_ids()));

alter policy "quotation_items: admins insert" on public.quotation_items
  with check ((select private.is_admin()) and quotation_id in (select private.org_quotation_ids()));
alter policy "quotation_items: admins update" on public.quotation_items
  using ((select private.is_admin()) and quotation_id in (select private.org_quotation_ids()))
  with check ((select private.is_admin()) and quotation_id in (select private.org_quotation_ids()));
alter policy "quotation_items: admins delete" on public.quotation_items
  using ((select private.is_admin()) and quotation_id in (select private.org_quotation_ids()));

alter policy "quotation_client_responses: admins or shared clients select" on public.quotation_client_responses
  using (((select private.is_admin()) and project_id in (select private.org_project_ids()))
         or (private.has_client_share(project_id) and private.can_view_quotation(quotation_id)));

-- Users: admins manage the accounts of their own firm only.
alter policy "profiles: update own or admin" on public.profiles
  using (id = (select auth.uid()) or ((select private.is_admin()) and organization_id = (select private.current_org_id())))
  with check (id = (select auth.uid()) or ((select private.is_admin()) and organization_id = (select private.current_org_id())));
-- A client may be staff in another firm: only the client role shows then.
alter policy "user_roles: select own or admin" on public.user_roles
  using (user_id = (select auth.uid()) or ((select private.is_admin()) and (
    private.is_colleague(user_id)
    or (private.can_view_profile(user_id) and exists (select 1 from public.roles r where r.id = role_id and r.key = 'client')))));
alter policy "user_roles: admin insert for others" on public.user_roles
  with check ((select private.is_admin()) and user_id <> (select auth.uid()) and private.is_colleague(user_id));
alter policy "user_roles: admin delete for others" on public.user_roles
  using ((select private.is_admin()) and user_id <> (select auth.uid()) and private.is_colleague(user_id));

-- =============================================================================================== functions that bypass RLS

create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_row jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  row_data jsonb := coalesce(new_row, old_row);
  row_project uuid := case when tg_table_name = 'projects' then (row_data ->> 'id')::uuid
                           else (row_data ->> 'project_id')::uuid end;
begin
  if tg_op = 'UPDATE' and old_row - 'updated_at' = new_row - 'updated_at' then
    return null;
  end if;

  insert into public.audit_logs (actor_id, action, table_name, record_id, project_id, organization_id, old_data, new_data)
  values (
    (select auth.uid()),
    lower(tg_op),
    tg_table_name,
    coalesce(row_data ->> 'id', row_data ->> 'project_id')::uuid,
    row_project,
    coalesce(
      (row_data ->> 'organization_id')::uuid,
      (select p.organization_id from public.projects p where p.id = row_project),
      (select u.organization_id from public.profiles u where u.id = (row_data ->> 'user_id')::uuid),
      private.current_org_id(),
      -- A client accepting an invitation: the firm of the admin who sent it.
      (select u.organization_id from public.profiles u where u.id = (row_data ->> 'assigned_by')::uuid)),
    old_row,
    new_row
  );
  return null;
end;
$$;

create or replace function private.notify_project_staff(target_project uuid, n_type text, n_title text, n_body text, admins_only boolean default false)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, project_id, type, title, body, link)
  select distinct u.user_id, target_project, n_type, left(n_title, 200), left(n_body, 1000), '/projects/' || target_project || '/client'
  from (
    select pm.user_id from public.project_members pm
    where pm.project_id = target_project and pm.member_role in ('lead', 'designer') and not admins_only
    union
    select ur.user_id from public.user_roles ur join public.roles r on r.id = ur.role_id where r.key = 'admin'
  ) u
  join public.profiles p on p.id = u.user_id
  join public.projects pr on pr.id = target_project and pr.organization_id = p.organization_id
  where p.is_active and u.user_id is distinct from (select auth.uid());
$$;

create or replace function public.workshop_hardware_rules()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.hardware_rules from public.workshop_settings s
  where private.is_staff() and s.organization_id = private.current_org_id();
$$;

create or replace function public.quotation_document_header(p_quotation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'company', (select jsonb_build_object('name', s.company_name, 'address', s.company_address, 'email', s.company_email,
                  'phone', s.company_phone, 'tax_id', s.company_tax_id) from public.workshop_settings s
                where s.organization_id = p.organization_id),
    'customer', jsonb_build_object('name', c.name, 'company_name', c.company_name, 'email', c.email, 'phone', c.phone,
                  'address_line1', c.address_line1, 'address_line2', c.address_line2, 'city', c.city,
                  'postal_code', c.postal_code, 'country_code', c.country_code),
    'project', jsonb_build_object('name', p.name, 'code', p.code, 'site_address', p.site_address))
  from public.quotations q
  join public.customers c on c.id = q.customer_id
  join public.projects p on p.id = q.project_id
  where q.id = p_quotation_id and private.can_view_quotation(p_quotation_id);
$$;

-- Files are stored under `<project id>/...`: count only the caller's firm. The database size stays the total.
create or replace function public.admin_space_usage()
returns table (database_bytes bigint, storage_bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return query
  select
    pg_catalog.pg_database_size(pg_catalog.current_database())::bigint,
    coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o
              where private.uuid_or_null(split_part(o.name, '/', 1)) in (select private.org_project_ids())), 0)::bigint;
end;
$$;

-- Same as before; the quotation rows no longer trust `is_admin()` alone.
create or replace function public.project_timeline(p_project_id uuid)
returns table (occurred_at timestamptz, event_type text, title text, detail text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  internal boolean := private.can_view_project_internal(p_project_id);
  uid uuid := (select auth.uid());
begin
  if not internal and not private.has_client_share(p_project_id) then
    return;
  end if;

  return query
  select * from (
    select p.created_at, 'project_created'::text, 'Project created'::text, null::text
    from public.projects p where p.id = p_project_id
    union all
    select cs.created_at, 'project_shared', 'Project shared with the client', null
    from public.client_shares cs where cs.project_id = p_project_id and (internal or cs.client_id = uid)
    union all
    select r.published_at, 'design_shared', format('Design version %s shared for review', r.review_number), r.message
    from public.design_reviews r where r.project_id = p_project_id
    union all
    select a.created_at, 'design_' || a.decision,
      format('Design version %s: %s', r.review_number, case a.decision when 'approved' then 'approved'
        when 'changes_requested' then 'changes requested' else 'rejected' end),
      a.comment
    from public.design_approvals a join public.design_reviews r on r.id = a.design_review_id where a.project_id = p_project_id
    union all
    select e.created_at, 'quotation_shared', format('Quotation %s (version %s) shared', q.quotation_number, q.version_number), null
    from public.quotation_events e join public.quotations q on q.id = e.quotation_id
    where q.project_id = p_project_id and e.event_type = 'shared'
      and private.can_view_quotation(q.id)
    union all
    select qr.created_at, 'quotation_' || qr.response,
      format('Quotation %s (version %s) %s', q.quotation_number, q.version_number,
        case qr.response when 'comment' then 'commented' else qr.response end), qr.comment
    from public.quotation_client_responses qr join public.quotations q on q.id = qr.quotation_id
    where qr.project_id = p_project_id and private.can_view_quotation(q.id)
    union all
    select cr.created_at, 'change_request_submitted', format('Change request submitted: %s', cr.title), null
    from public.change_requests cr where cr.project_id = p_project_id
    union all
    select cr.responded_at, 'change_request_updated', format('Change request answered: %s', cr.title), replace(cr.status, '_', ' ')
    from public.change_requests cr where cr.project_id = p_project_id and cr.responded_at is not null
    union all
    select pe.created_at,
      case when pe.to_value = 'materials_preparation' then 'production_started'
           when pe.to_value = 'ready_for_installation' then 'ready_for_installation'
           when pe.to_value = 'completed' then 'production_completed' end,
      case when pe.to_value = 'materials_preparation' then 'Production started'
           when pe.to_value = 'ready_for_installation' then 'Ready for installation'
           when pe.to_value = 'completed' then 'Production completed' end,
      null
    from public.production_events pe join public.production_orders po on po.id = pe.production_order_id
    where po.project_id = p_project_id and pe.event_type = 'status_changed'
      and ((pe.from_value = 'design_approved' and pe.to_value = 'materials_preparation')
        or (pe.from_value = 'quality_control' and pe.to_value = 'ready_for_installation')
        or pe.to_value = 'completed')
    union all
    select pe.created_at, 'installation_' || case pe.event_type when 'installation_status_changed' then 'completed' else 'scheduled' end,
      case pe.event_type when 'installation_scheduled' then 'Installation scheduled'
        when 'installation_rescheduled' then 'Installation rescheduled' else 'Installation completed' end,
      case when pe.event_type <> 'installation_status_changed' then
        (select to_char(i.planned_start at time zone 'UTC', 'YYYY-MM-DD') from public.installations i where i.production_order_id = po.id) end
    from public.production_events pe join public.production_orders po on po.id = pe.production_order_id
    where po.project_id = p_project_id
      and (pe.event_type in ('installation_scheduled', 'installation_rescheduled')
        or (pe.event_type = 'installation_status_changed' and pe.to_value = 'completed'))
    union all
    select v.created_at, 'project_completed', 'Project completed', null
    from public.project_versions v
    where v.project_id = p_project_id and v.snapshot ->> 'status' = 'completed' and v.label like 'Status:%'
  ) t (occurred_at, event_type, title, detail)
  order by t.occurred_at desc;
end;
$$;
