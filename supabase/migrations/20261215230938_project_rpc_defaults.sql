-- Parameter defaults for the project RPCs, so optional (nullable) arguments can be omitted.
-- update_project keeps the current type/status when they are omitted.

create or replace function public.create_project(
  p_customer_id uuid,
  p_name text,
  p_description text default null,
  p_project_type text default 'custom_furniture',
  p_status text default 'draft',
  p_assigned_to uuid default null,
  p_estimated_price numeric default null,
  p_internal_notes text default null,
  p_actual_price numeric default null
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
  p_description text default null,
  p_project_type text default null,
  p_status text default null,
  p_assigned_to uuid default null,
  p_estimated_price numeric default null,
  p_internal_notes text default null,
  p_actual_price numeric default null,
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
      project_type = coalesce(p_project_type, project_type),
      status = coalesce(p_status, status),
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
