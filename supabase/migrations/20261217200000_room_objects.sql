-- Fixed 3D objects in a room (appliances, furniture, decor, lighting). Additive only.
-- Never manufactured: the cutting list, BOM, hardware list and quotations read furniture_items and countertops only.
-- catalog_id refers to the object catalog in code (features/furniture/objects/catalog.ts), which owns size and model.

create table if not exists public.room_objects (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  room_id       uuid not null references public.rooms (id) on delete cascade,
  catalog_id    text not null check (catalog_id ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  name          text not null check (char_length(name) between 1 and 120),
  position_x_mm integer not null check (position_x_mm between -1000000 and 1000000),
  position_y_mm integer not null check (position_y_mm between -1000000 and 1000000),
  elevation_mm  integer not null default 0 check (elevation_mm between 0 and 10000),
  rotation_deg  numeric(7, 3) not null default 0 check (rotation_deg >= 0 and rotation_deg < 360),
  allow_overlap boolean not null default false,
  sort_order    integer not null default 0,
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on column public.room_objects.elevation_mm is 'Height of the model origin above the floor (floor, worktop surface or ceiling, per catalog origin)';

create index if not exists room_objects_project_idx on public.room_objects (project_id);
create index if not exists room_objects_room_idx on public.room_objects (room_id, sort_order);
create index if not exists room_objects_created_by_idx on public.room_objects (created_by);

create or replace trigger set_updated_at before update on public.room_objects
  for each row execute function private.set_updated_at();
create or replace trigger prevent_parent_change before update on public.room_objects
  for each row execute function private.prevent_parent_change('project_id');
create or replace trigger check_furniture_room before insert or update of room_id, project_id on public.room_objects
  for each row execute function private.check_furniture_room();

alter table public.room_objects enable row level security;

create policy "room_objects: select" on public.room_objects
  for select to authenticated using (private.can_view_project(project_id));
create policy "room_objects: editors insert" on public.room_objects
  for insert to authenticated with check (private.can_edit_project(project_id));
create policy "room_objects: editors update" on public.room_objects
  for update to authenticated using (private.can_edit_project(project_id)) with check (private.can_edit_project(project_id));
create policy "room_objects: editors delete" on public.room_objects
  for delete to authenticated using (private.can_edit_project(project_id));

-- Saves cabinets and countertops (existing save_furniture_layout) and room objects in one transaction.
-- Same rules: client-generated UUIDs, retried inserts become updates, updates only when updated_at matches.
-- SECURITY INVOKER: RLS and triggers apply. Errors: 40001 conflict, 23514 other project, 42501 not allowed.
create or replace function public.save_room_layout(
  p_project_id uuid,
  p_room_id uuid,
  p_cabinets jsonb,
  p_countertops jsonb,
  p_objects jsonb,
  p_deleted_cabinet_ids uuid[],
  p_deleted_countertop_ids uuid[],
  p_deleted_object_ids uuid[]
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r jsonb;
  v_id uuid;
  v_expected timestamptz;
  v_updated timestamptz;
  v_objects jsonb := '{}';
  v_result jsonb;
begin
  v_result := public.save_furniture_layout(
    p_project_id, p_room_id, p_cabinets, p_countertops, p_deleted_cabinet_ids, p_deleted_countertop_ids);

  delete from public.room_objects
  where id = any(coalesce(p_deleted_object_ids, '{}')) and project_id = p_project_id and room_id = p_room_id;

  for r in select * from jsonb_array_elements(coalesce(p_objects, '[]')) loop
    v_id := (r->>'id')::uuid;
    v_expected := (r->>'expected_updated_at')::timestamptz;
    v_updated := null;
    if v_expected is null then
      insert into public.room_objects as o (
        id, project_id, room_id, catalog_id, name, position_x_mm, position_y_mm, elevation_mm, rotation_deg,
        allow_overlap, sort_order
      ) values (
        v_id, p_project_id, p_room_id, r->>'catalog_id', r->>'name', (r->>'position_x_mm')::integer,
        (r->>'position_y_mm')::integer, (r->>'elevation_mm')::integer, (r->>'rotation_deg')::numeric,
        (r->>'allow_overlap')::boolean, (r->>'sort_order')::integer
      )
      on conflict (id) do update set
        room_id = excluded.room_id, catalog_id = excluded.catalog_id, name = excluded.name,
        position_x_mm = excluded.position_x_mm, position_y_mm = excluded.position_y_mm,
        elevation_mm = excluded.elevation_mm, rotation_deg = excluded.rotation_deg,
        allow_overlap = excluded.allow_overlap, sort_order = excluded.sort_order
      where o.project_id = p_project_id
      returning o.updated_at into v_updated;
      if v_updated is null then
        raise exception 'Object % belongs to another project', v_id using errcode = 'check_violation';
      end if;
    else
      update public.room_objects set
        room_id = p_room_id, catalog_id = r->>'catalog_id', name = r->>'name',
        position_x_mm = (r->>'position_x_mm')::integer, position_y_mm = (r->>'position_y_mm')::integer,
        elevation_mm = (r->>'elevation_mm')::integer, rotation_deg = (r->>'rotation_deg')::numeric,
        allow_overlap = (r->>'allow_overlap')::boolean, sort_order = (r->>'sort_order')::integer
      where id = v_id and project_id = p_project_id and updated_at = v_expected
      returning updated_at into v_updated;
      if v_updated is null then
        raise exception 'Object % was changed or removed by someone else', v_id using errcode = 'serialization_failure';
      end if;
    end if;
    v_objects := v_objects || jsonb_build_object(v_id::text, v_updated);
  end loop;

  return v_result || jsonb_build_object('objects', v_objects);
end;
$$;

revoke all on function public.save_room_layout(uuid, uuid, jsonb, jsonb, jsonb, uuid[], uuid[], uuid[]) from public, anon;
grant execute on function public.save_room_layout(uuid, uuid, jsonb, jsonb, jsonb, uuid[], uuid[], uuid[]) to authenticated;
