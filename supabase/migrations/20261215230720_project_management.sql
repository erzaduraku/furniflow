-- Project management: project types, workflow statuses, assignment, staff-only details,
-- automatic versions and transactional create/update functions. Additive; no data is deleted.

-- ---------------------------------------------------------------------------
-- Workflow statuses (old values are remapped; existing rows keep their meaning)
-- ---------------------------------------------------------------------------
alter table public.projects drop constraint if exists projects_status_check;
update public.projects
set status = case status
  when 'design' then 'designing'
  when 'review' then 'waiting_for_client_approval'
  when 'production' then 'in_production'
  else status
end
where status in ('design', 'review', 'production');
alter table public.projects add constraint projects_status_check check (status in (
  'draft', 'designing', 'waiting_for_client_approval', 'approved', 'in_production',
  'ready_for_installation', 'installed', 'completed', 'cancelled'
));

-- Allowed status changes. Mirrored in features/projects/status.ts.
create or replace function private.project_status_allowed(from_status text, to_status text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select from_status = to_status or to_status = any (case from_status
    when 'draft' then array['designing', 'cancelled']
    when 'designing' then array['draft', 'waiting_for_client_approval', 'cancelled']
    when 'waiting_for_client_approval' then array['designing', 'approved', 'cancelled']
    when 'approved' then array['designing', 'in_production', 'cancelled']
    when 'in_production' then array['ready_for_installation', 'cancelled']
    when 'ready_for_installation' then array['in_production', 'installed', 'cancelled']
    when 'installed' then array['ready_for_installation', 'completed']
    when 'cancelled' then array['draft']
    else array[]::text[]
  end);
$$;

create or replace function private.check_project_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.project_status_allowed(old.status, new.status) then
    raise exception 'A project cannot move from % to %', old.status, new.status
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace trigger check_status_transition
  before update of status on public.projects
  for each row execute function private.check_project_status_transition();

-- ---------------------------------------------------------------------------
-- Project type, assignee, generated code
-- ---------------------------------------------------------------------------
alter table public.projects
  add column if not exists project_type text not null default 'custom_furniture'
    check (project_type in ('kitchen', 'wardrobe', 'living_room', 'bathroom', 'bedroom', 'office', 'hallway', 'custom_furniture')),
  add column if not exists assigned_to uuid references public.profiles (id) on delete set null;

alter table public.projects add constraint projects_description_length check (description is null or char_length(description) <= 5000);

create index if not exists projects_assigned_to_idx on public.projects (assigned_to);
create index if not exists projects_created_at_idx on public.projects (created_at desc) where deleted_at is null;
create index if not exists projects_project_type_idx on public.projects (project_type) where deleted_at is null;

create sequence if not exists public.project_code_seq;
grant usage on sequence public.project_code_seq to authenticated;
alter table public.projects
  alter column code set default ('P' || to_char(now(), 'YY') || '-' || lpad(nextval('public.project_code_seq')::text, 4, '0')),
  alter column created_by set default auth.uid();

-- The assignee must be an active admin or employee.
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
    or not exists (select 1 from public.profiles p where p.id = new.assigned_to and p.is_active)
  ) then
    raise exception 'Projects can only be assigned to active workshop staff'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.check_project_assignee() from public, anon, authenticated;

create or replace trigger check_assignee
  before insert or update of assigned_to on public.projects
  for each row execute function private.check_project_assignee();

-- Active projects need an active customer (also checked when an archived project is restored).
create or replace function private.check_project_customer_active()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted_at is null and exists (
    select 1 from public.customers c where c.id = new.customer_id and c.deleted_at is not null
  ) then
    raise exception 'The customer of this project is archived'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.check_project_customer_active() from public, anon, authenticated;

create or replace trigger check_customer_active
  before insert or update of customer_id, deleted_at on public.projects
  for each row execute function private.check_project_customer_active();

-- The assignee becomes the project lead, which gives access through RLS.
-- Runs as the caller: only admins can change assigned_to (protect_project_columns).
create or replace function private.sync_project_assignee()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.assigned_to is not distinct from old.assigned_to then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.assigned_to is not null then
    delete from public.project_members
    where project_id = new.id and user_id = old.assigned_to and member_role = 'lead';
  end if;
  if new.assigned_to is not null then
    insert into public.project_members (project_id, user_id, member_role, added_by)
    values (new.id, new.assigned_to, 'lead', (select auth.uid()))
    on conflict (project_id, user_id) do update set member_role = 'lead';
  end if;
  return null;
end;
$$;

create or replace trigger sync_assignee
  after insert or update of assigned_to on public.projects
  for each row execute function private.sync_project_assignee();

-- Employees can edit project details but not ownership, customer, assignee or deletion state.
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
       or new.assigned_to is distinct from old.assigned_to
       or new.deleted_at is distinct from old.deleted_at
       or new.created_at <> old.created_at then
      raise exception 'Only admins can change the customer, code, owner, assignee or deletion state of a project'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff-only project details. Kept out of `projects` because shared clients can read that table.
-- ---------------------------------------------------------------------------
create table if not exists public.project_internals (
  project_id      uuid primary key references public.projects (id) on delete cascade,
  estimated_price numeric(12, 2) check (estimated_price is null or estimated_price >= 0),
  internal_notes  text check (internal_notes is null or char_length(internal_notes) <= 5000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.project_internals enable row level security;
revoke all on public.project_internals from anon;

create policy "project_internals: select staff" on public.project_internals
  for select to authenticated
  using ((select private.is_admin()) or private.is_project_member(project_id));

create policy "project_internals: admin insert" on public.project_internals
  for insert to authenticated
  with check ((select private.is_admin()));

create policy "project_internals: editors update" on public.project_internals
  for update to authenticated
  using (private.can_edit_project(project_id))
  with check (private.can_edit_project(project_id));

create policy "project_internals: admin delete" on public.project_internals
  for delete to authenticated
  using ((select private.is_admin()));

create or replace trigger set_updated_at before update on public.project_internals
  for each row execute function private.set_updated_at();
create or replace trigger audit_row after insert or update or delete on public.project_internals
  for each row execute function private.audit_row();
create or replace trigger prevent_parent_change before update of project_id on public.project_internals
  for each row execute function private.prevent_parent_change('project_id');

-- Actual price: admin-only, alongside the other internal costs.
alter table public.project_financials
  add column if not exists actual_price numeric(12, 2) check (actual_price is null or actual_price >= 0);

-- ---------------------------------------------------------------------------
-- Versions: one per significant change, created in the same transaction.
-- Mapping: label = generated change summary, notes = optional user description, snapshot = data.
-- Snapshots never include project_internals or project_financials: clients can read versions.
-- ---------------------------------------------------------------------------
create or replace function private.create_project_version()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  changes text[] := '{}';
  next_version integer;
begin
  if tg_op = 'INSERT' then
    changes := array['Project created'];
  else
    if new.name is distinct from old.name then changes := changes || 'Name changed'::text; end if;
    if new.status is distinct from old.status then
      changes := changes || format('Status: %s → %s', old.status, new.status);
    end if;
    if new.project_type is distinct from old.project_type then changes := changes || 'Project type changed'::text; end if;
    if new.description is distinct from old.description then changes := changes || 'Description updated'::text; end if;
    if new.assigned_to is distinct from old.assigned_to then changes := changes || 'Assignee changed'::text; end if;
    if new.customer_id is distinct from old.customer_id then changes := changes || 'Customer changed'::text; end if;
    if new.site_address is distinct from old.site_address then changes := changes || 'Site address updated'::text; end if;
    if cardinality(changes) = 0 then return null; end if;
  end if;

  select coalesce(max(v.version_number), 0) + 1 into next_version
  from public.project_versions v where v.project_id = new.id;

  insert into public.project_versions (project_id, version_number, label, notes, snapshot, created_by)
  values (
    new.id,
    next_version,
    left(array_to_string(changes, '; '), 200),
    nullif(current_setting('furniflow.change_note', true), ''),
    jsonb_build_object(
      'code', new.code,
      'name', new.name,
      'description', new.description,
      'project_type', new.project_type,
      'status', new.status,
      'customer_id', new.customer_id,
      'assigned_to', new.assigned_to,
      'site_address', new.site_address
    ),
    (select auth.uid())
  );
  return null;
end;
$$;

create or replace trigger create_version
  after insert or update on public.projects
  for each row execute function private.create_project_version();

-- ---------------------------------------------------------------------------
-- Transactional create / update. SECURITY INVOKER: RLS and triggers apply to the caller.
-- ---------------------------------------------------------------------------
create or replace function public.create_project(
  p_customer_id uuid,
  p_name text,
  p_description text,
  p_project_type text,
  p_status text,
  p_assigned_to uuid,
  p_estimated_price numeric,
  p_internal_notes text,
  p_actual_price numeric
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.projects (customer_id, name, description, project_type, status, assigned_to)
  values (p_customer_id, p_name, p_description, p_project_type, p_status, p_assigned_to)
  returning id into new_id;

  insert into public.project_internals (project_id, estimated_price, internal_notes)
  values (new_id, p_estimated_price, p_internal_notes);

  if p_actual_price is not null then
    insert into public.project_financials (project_id, actual_price) values (new_id, p_actual_price);
  end if;
  return new_id;
end;
$$;

-- Fails with 40001 if the project changed since `p_expected_updated_at` (no silent overwrite),
-- P0002 if it is missing or archived, 42501 if the caller may not edit it.
-- The assignee and actual price are only applied for admins; others must pass the current assignee.
create or replace function public.update_project(
  p_project_id uuid,
  p_expected_updated_at timestamptz,
  p_name text,
  p_description text,
  p_project_type text,
  p_status text,
  p_assigned_to uuid,
  p_estimated_price numeric,
  p_internal_notes text,
  p_actual_price numeric,
  p_change_note text default null
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_updated_at timestamptz;
  current_updated_at timestamptz;
begin
  perform set_config('furniflow.change_note', coalesce(left(p_change_note, 2000), ''), true);

  update public.projects
  set name = p_name,
      description = p_description,
      project_type = p_project_type,
      status = p_status,
      assigned_to = p_assigned_to
  where id = p_project_id and deleted_at is null and updated_at = p_expected_updated_at
  returning updated_at into new_updated_at;

  if new_updated_at is null then
    select p.updated_at into current_updated_at
    from public.projects p where p.id = p_project_id and p.deleted_at is null;
    if current_updated_at is null then
      raise exception 'Project not found' using errcode = 'no_data_found';
    elsif current_updated_at <> p_expected_updated_at then
      raise exception 'The project was changed by someone else' using errcode = 'serialization_failure';
    else
      raise exception 'Not allowed to edit this project' using errcode = 'insufficient_privilege';
    end if;
  end if;

  -- Plain update: an upsert would also need the admin-only insert policy.
  update public.project_internals
  set estimated_price = p_estimated_price, internal_notes = p_internal_notes
  where project_id = p_project_id;
  if not found and private.is_admin() then
    insert into public.project_internals (project_id, estimated_price, internal_notes)
    values (p_project_id, p_estimated_price, p_internal_notes);
  end if;

  if private.is_admin() then
    insert into public.project_financials (project_id, actual_price)
    values (p_project_id, p_actual_price)
    on conflict (project_id) do update set actual_price = excluded.actual_price;
  end if;

  perform set_config('furniflow.change_note', '', true);
  return new_updated_at;
end;
$$;

revoke all on function public.create_project(uuid, text, text, text, text, uuid, numeric, text, numeric) from public, anon;
grant execute on function public.create_project(uuid, text, text, text, text, uuid, numeric, text, numeric) to authenticated;
revoke all on function public.update_project(uuid, timestamptz, text, text, text, text, uuid, numeric, text, numeric, text) from public, anon;
grant execute on function public.update_project(uuid, timestamptz, text, text, text, text, uuid, numeric, text, numeric, text) to authenticated;

revoke all on function private.project_status_allowed(text, text) from public, anon;
grant execute on function private.project_status_allowed(text, text) to authenticated;
