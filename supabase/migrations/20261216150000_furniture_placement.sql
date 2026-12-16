-- Furniture placement editor: cabinet positions in a room, countertops, and one transactional layout save. Additive only.
--
-- Placement uses the room's plan coordinates (integer mm, x right / y down): the cabinet origin (rear-left-bottom
-- corner, the engine's origin) plus a clockwise rotation about it and the height of the cabinet bottom above the floor.
-- Rows without a position are cabinets not placed in a room yet (created in the configurator).

alter table public.furniture_items
  add column if not exists position_x_mm integer check (position_x_mm between -1000000 and 1000000),
  add column if not exists position_y_mm integer check (position_y_mm between -1000000 and 1000000),
  add column if not exists elevation_mm integer not null default 0 check (elevation_mm between 0 and 10000),
  add column if not exists rotation_deg numeric(7, 3) not null default 0 check (rotation_deg >= 0 and rotation_deg < 360),
  add column if not exists allow_overlap boolean not null default false;

alter table public.furniture_items drop constraint if exists furniture_items_position_pair;
alter table public.furniture_items
  add constraint furniture_items_position_pair check ((position_x_mm is null) = (position_y_mm is null));

comment on column public.furniture_items.position_x_mm is 'Plan x of the cabinet origin (rear-left corner), room coordinates in mm; null = not placed';
comment on column public.furniture_items.rotation_deg is 'Clockwise plan rotation about the origin, degrees [0, 360)';
comment on column public.furniture_items.elevation_mm is 'Height of the cabinet bottom above the floor (wall cabinets: mounting height)';
comment on column public.furniture_items.allow_overlap is 'Explicit exception: overlaps with other furniture are accepted for this cabinet';

-- ---------------------------------------------------------------------------- countertops
-- Generated from the base cabinet arrangement and editable. Fabrication (cut-outs, joints) is not modelled.
create table if not exists public.countertops (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references public.projects (id) on delete cascade,
  room_id            uuid not null references public.rooms (id) on delete cascade,
  name               text not null check (char_length(name) between 1 and 120),
  position_x_mm      integer not null check (position_x_mm between -1000000 and 1000000),
  position_y_mm      integer not null check (position_y_mm between -1000000 and 1000000),
  elevation_mm       integer not null check (elevation_mm between 0 and 10000),
  rotation_deg       numeric(7, 3) not null default 0 check (rotation_deg >= 0 and rotation_deg < 360),
  length_mm          integer not null check (length_mm between 1 and 20000),
  depth_mm           integer not null check (depth_mm between 1 and 3000),
  thickness_mm       integer not null check (thickness_mm between 6 and 150),
  overhang_front_mm  integer not null default 0 check (overhang_front_mm between 0 and 1000),
  overhang_back_mm   integer not null default 0 check (overhang_back_mm between 0 and 1000),
  overhang_left_mm   integer not null default 0 check (overhang_left_mm between 0 and 1000),
  overhang_right_mm  integer not null default 0 check (overhang_right_mm between 0 and 1000),
  material_id        text check (char_length(material_id) between 1 and 100),
  cabinet_ids        uuid[] not null default '{}',
  sort_order         integer not null default 0,
  created_by         uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists countertops_project_idx on public.countertops (project_id);
create index if not exists countertops_room_idx on public.countertops (room_id, sort_order);
create index if not exists countertops_created_by_idx on public.countertops (created_by);

create or replace trigger set_updated_at before update on public.countertops
  for each row execute function private.set_updated_at();

create or replace trigger prevent_parent_change before update on public.countertops
  for each row execute function private.prevent_parent_change('project_id');

-- Same rule as cabinets: the room must belong to the countertop's project.
create or replace trigger check_furniture_room before insert or update of room_id, project_id on public.countertops
  for each row execute function private.check_furniture_room();

alter table public.countertops enable row level security;

create policy "countertops: select" on public.countertops
  for select to authenticated
  using (private.can_view_project(project_id));

create policy "countertops: editors insert" on public.countertops
  for insert to authenticated
  with check (private.can_edit_project(project_id));

create policy "countertops: editors update" on public.countertops
  for update to authenticated
  using (private.can_edit_project(project_id))
  with check (private.can_edit_project(project_id));

create policy "countertops: editors delete" on public.countertops
  for delete to authenticated
  using (private.can_edit_project(project_id));

-- ---------------------------------------------------------------------------- save_furniture_layout
-- Writes the changed cabinets and countertops of one room and deletes the removed ones, in one transaction.
-- Rows are matched by client-generated UUIDs, so a retried save never creates duplicates: a row sent as new
-- (expected_updated_at null) that already exists in the project (an earlier attempt that succeeded) is updated.
-- Existing rows are updated only when their updated_at still equals expected_updated_at.
-- The application regenerates and validates every cabinet (engine) and the layout (room geometry) before calling this.
-- SECURITY INVOKER: RLS and triggers apply to the caller.
-- Errors: 40001 a row was changed or removed by someone else, 23514 an id belongs to another project, 42501 not allowed.
create or replace function public.save_furniture_layout(
  p_project_id uuid,
  p_room_id uuid,
  p_cabinets jsonb,
  p_countertops jsonb,
  p_deleted_cabinet_ids uuid[],
  p_deleted_countertop_ids uuid[]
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
  v_cabinets jsonb := '{}';
  v_countertops jsonb := '{}';
begin
  delete from public.furniture_items
  where id = any(coalesce(p_deleted_cabinet_ids, '{}')) and project_id = p_project_id and room_id = p_room_id;
  delete from public.countertops
  where id = any(coalesce(p_deleted_countertop_ids, '{}')) and project_id = p_project_id and room_id = p_room_id;

  for r in select * from jsonb_array_elements(coalesce(p_cabinets, '[]')) loop
    v_id := (r->>'id')::uuid;
    v_expected := (r->>'expected_updated_at')::timestamptz;
    v_updated := null;
    if v_expected is null then
      insert into public.furniture_items as f (
        id, project_id, room_id, category, cabinet_type, name, width_mm, height_mm, depth_mm, config, components,
        engine_version, sort_order, position_x_mm, position_y_mm, elevation_mm, rotation_deg, allow_overlap
      ) values (
        v_id, p_project_id, p_room_id, r->>'category', r->>'cabinet_type', r->>'name', (r->>'width_mm')::integer,
        (r->>'height_mm')::integer, (r->>'depth_mm')::integer, r->'config', r->'components', (r->>'engine_version')::integer,
        (r->>'sort_order')::integer, (r->>'position_x_mm')::integer, (r->>'position_y_mm')::integer,
        (r->>'elevation_mm')::integer, (r->>'rotation_deg')::numeric, (r->>'allow_overlap')::boolean
      )
      on conflict (id) do update set
        room_id = excluded.room_id, category = excluded.category, cabinet_type = excluded.cabinet_type, name = excluded.name,
        width_mm = excluded.width_mm, height_mm = excluded.height_mm, depth_mm = excluded.depth_mm, config = excluded.config,
        components = excluded.components, engine_version = excluded.engine_version, sort_order = excluded.sort_order,
        position_x_mm = excluded.position_x_mm, position_y_mm = excluded.position_y_mm, elevation_mm = excluded.elevation_mm,
        rotation_deg = excluded.rotation_deg, allow_overlap = excluded.allow_overlap
      where f.project_id = p_project_id
      returning f.updated_at into v_updated;
      if v_updated is null then
        raise exception 'Cabinet % belongs to another project', v_id using errcode = 'check_violation';
      end if;
    else
      update public.furniture_items set
        room_id = p_room_id, category = r->>'category', cabinet_type = r->>'cabinet_type', name = r->>'name',
        width_mm = (r->>'width_mm')::integer, height_mm = (r->>'height_mm')::integer, depth_mm = (r->>'depth_mm')::integer,
        config = r->'config', components = r->'components', engine_version = (r->>'engine_version')::integer,
        sort_order = (r->>'sort_order')::integer, position_x_mm = (r->>'position_x_mm')::integer,
        position_y_mm = (r->>'position_y_mm')::integer, elevation_mm = (r->>'elevation_mm')::integer,
        rotation_deg = (r->>'rotation_deg')::numeric, allow_overlap = (r->>'allow_overlap')::boolean
      where id = v_id and project_id = p_project_id and updated_at = v_expected
      returning updated_at into v_updated;
      if v_updated is null then
        raise exception 'Cabinet % was changed or removed by someone else', v_id using errcode = 'serialization_failure';
      end if;
    end if;
    v_cabinets := v_cabinets || jsonb_build_object(v_id::text, v_updated);
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p_countertops, '[]')) loop
    v_id := (r->>'id')::uuid;
    v_expected := (r->>'expected_updated_at')::timestamptz;
    v_updated := null;
    if v_expected is null then
      insert into public.countertops as t (
        id, project_id, room_id, name, position_x_mm, position_y_mm, elevation_mm, rotation_deg, length_mm, depth_mm,
        thickness_mm, overhang_front_mm, overhang_back_mm, overhang_left_mm, overhang_right_mm, material_id, cabinet_ids, sort_order
      ) values (
        v_id, p_project_id, p_room_id, r->>'name', (r->>'position_x_mm')::integer, (r->>'position_y_mm')::integer,
        (r->>'elevation_mm')::integer, (r->>'rotation_deg')::numeric, (r->>'length_mm')::integer, (r->>'depth_mm')::integer,
        (r->>'thickness_mm')::integer, (r->>'overhang_front_mm')::integer, (r->>'overhang_back_mm')::integer,
        (r->>'overhang_left_mm')::integer, (r->>'overhang_right_mm')::integer, r->>'material_id',
        array(select jsonb_array_elements_text(coalesce(r->'cabinet_ids', '[]')))::uuid[], (r->>'sort_order')::integer
      )
      on conflict (id) do update set
        room_id = excluded.room_id, name = excluded.name, position_x_mm = excluded.position_x_mm,
        position_y_mm = excluded.position_y_mm, elevation_mm = excluded.elevation_mm, rotation_deg = excluded.rotation_deg,
        length_mm = excluded.length_mm, depth_mm = excluded.depth_mm, thickness_mm = excluded.thickness_mm,
        overhang_front_mm = excluded.overhang_front_mm, overhang_back_mm = excluded.overhang_back_mm,
        overhang_left_mm = excluded.overhang_left_mm, overhang_right_mm = excluded.overhang_right_mm,
        material_id = excluded.material_id, cabinet_ids = excluded.cabinet_ids, sort_order = excluded.sort_order
      where t.project_id = p_project_id
      returning t.updated_at into v_updated;
      if v_updated is null then
        raise exception 'Countertop % belongs to another project', v_id using errcode = 'check_violation';
      end if;
    else
      update public.countertops set
        room_id = p_room_id, name = r->>'name', position_x_mm = (r->>'position_x_mm')::integer,
        position_y_mm = (r->>'position_y_mm')::integer, elevation_mm = (r->>'elevation_mm')::integer,
        rotation_deg = (r->>'rotation_deg')::numeric, length_mm = (r->>'length_mm')::integer, depth_mm = (r->>'depth_mm')::integer,
        thickness_mm = (r->>'thickness_mm')::integer, overhang_front_mm = (r->>'overhang_front_mm')::integer,
        overhang_back_mm = (r->>'overhang_back_mm')::integer, overhang_left_mm = (r->>'overhang_left_mm')::integer,
        overhang_right_mm = (r->>'overhang_right_mm')::integer, material_id = r->>'material_id',
        cabinet_ids = array(select jsonb_array_elements_text(coalesce(r->'cabinet_ids', '[]')))::uuid[],
        sort_order = (r->>'sort_order')::integer
      where id = v_id and project_id = p_project_id and updated_at = v_expected
      returning updated_at into v_updated;
      if v_updated is null then
        raise exception 'Countertop % was changed or removed by someone else', v_id using errcode = 'serialization_failure';
      end if;
    end if;
    v_countertops := v_countertops || jsonb_build_object(v_id::text, v_updated);
  end loop;

  return jsonb_build_object('cabinets', v_cabinets, 'countertops', v_countertops);
end;
$$;

revoke all on function public.save_furniture_layout(uuid, uuid, jsonb, jsonb, uuid[], uuid[]) from public, anon;
grant execute on function public.save_furniture_layout(uuid, uuid, jsonb, jsonb, uuid[], uuid[]) to authenticated;
