-- Room-wide default materials for the layout editor ("Materialet e kuzhinës").
-- Priority (resolved in code): part override > cabinet override > room default > workshop default.
-- Keys: front, body, countertop, handle, plinth, wall, floor; values are material ids (validated by the app).

alter table public.rooms
  add column if not exists material_defaults jsonb not null default '{}'::jsonb;

alter table public.rooms
  add constraint rooms_material_defaults_shape check (
    jsonb_typeof(material_defaults) = 'object'
    and (material_defaults - array['front', 'body', 'countertop', 'handle', 'plinth', 'wall', 'floor']) = '{}'::jsonb
  );

-- save_room_layout gains p_material_defaults so the layout and the room defaults are saved in one transaction.
-- The old 8-argument version is dropped (a second overload would make named calls ambiguous); the new parameter
-- defaults to null (= leave the room defaults unchanged), so callers that do not send it keep working.
drop function if exists public.save_room_layout(uuid, uuid, jsonb, jsonb, jsonb, uuid[], uuid[], uuid[]);

-- Saves cabinets and countertops (existing save_furniture_layout), room objects and the room's default materials.
-- Same rules: client-generated UUIDs, retried inserts become updates, updates only when updated_at matches.
-- SECURITY INVOKER: RLS and triggers apply. Errors: 40001 conflict, 23514 other project, 42501 not allowed,
-- 22023 invalid material defaults.
create or replace function public.save_room_layout(
  p_project_id uuid,
  p_room_id uuid,
  p_cabinets jsonb,
  p_countertops jsonb,
  p_objects jsonb,
  p_deleted_cabinet_ids uuid[],
  p_deleted_countertop_ids uuid[],
  p_deleted_object_ids uuid[],
  p_material_defaults jsonb default null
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
  v_defaults jsonb;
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

  -- Room defaults: written only when sent and different, so an unchanged save does not touch the room row.
  if p_material_defaults is not null then
    if jsonb_typeof(p_material_defaults) <> 'object' then
      raise exception 'Material defaults must be an object' using errcode = 'invalid_parameter_value';
    end if;
    select material_defaults into v_defaults
    from public.rooms where id = p_room_id and project_id = p_project_id and deleted_at is null;
    if not found then
      raise exception 'Room % belongs to another project', p_room_id using errcode = 'check_violation';
    end if;
    if v_defaults is distinct from p_material_defaults then
      update public.rooms set material_defaults = p_material_defaults
      where id = p_room_id and project_id = p_project_id;
      if not found then
        raise exception 'Not allowed to change room %', p_room_id using errcode = 'insufficient_privilege';
      end if;
    end if;
  end if;

  return v_result || jsonb_build_object('objects', v_objects);
end;
$$;

revoke all on function public.save_room_layout(uuid, uuid, jsonb, jsonb, jsonb, uuid[], uuid[], uuid[], jsonb) from public, anon;
grant execute on function public.save_room_layout(uuid, uuid, jsonb, jsonb, jsonb, uuid[], uuid[], uuid[], jsonb) to authenticated;

-- The design snapshot carries the room defaults, so changing them after approval marks the design as changed.
-- The key is added only when a room has defaults: rooms without them hash exactly as before, so approvals made
-- before this migration stay current.
create or replace function private.project_design_snapshot(target_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'format', 1,
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'room', jsonb_build_object('id', r.id, 'project_id', r.project_id, 'name', r.name, 'room_type', r.room_type,
                                   'ceiling_height_mm', r.ceiling_height_mm)
                || case when r.material_defaults <> '{}'::jsonb
                        then jsonb_build_object('material_defaults', r.material_defaults)
                        else '{}'::jsonb end,
        'walls', coalesce((
          select jsonb_agg(jsonb_build_object('id', w.id, 'sequence', w.sequence, 'name', w.name,
                   'start_x_mm', w.start_x_mm, 'start_y_mm', w.start_y_mm, 'end_x_mm', w.end_x_mm, 'end_y_mm', w.end_y_mm,
                   'thickness_mm', w.thickness_mm, 'height_mm', w.height_mm) order by w.sequence)
          from public.walls w where w.room_id = r.id), '[]'::jsonb),
        'openings', coalesce((
          select jsonb_agg(jsonb_build_object('id', o.id, 'wall_id', o.wall_id, 'opening_type', o.opening_type,
                   'offset_mm', o.offset_mm, 'width_mm', o.width_mm, 'height_mm', o.height_mm,
                   'sill_height_mm', o.sill_height_mm, 'swing', o.swing, 'properties', o.properties) order by o.id)
          from public.room_openings o join public.walls w on w.id = o.wall_id where w.room_id = r.id), '[]'::jsonb),
        'obstacles', coalesce((
          select jsonb_agg(jsonb_build_object('id', ob.id, 'wall_id', ob.wall_id, 'obstacle_type', ob.obstacle_type,
                   'label', ob.label, 'x_mm', ob.x_mm, 'y_mm', ob.y_mm, 'z_mm', ob.z_mm, 'width_mm', ob.width_mm,
                   'depth_mm', ob.depth_mm, 'height_mm', ob.height_mm, 'rotation_deg', ob.rotation_deg) order by ob.id)
          from public.room_obstacles ob where ob.room_id = r.id), '[]'::jsonb),
        'furniture', coalesce((
          select jsonb_agg(jsonb_build_object('id', f.id, 'project_id', f.project_id, 'room_id', f.room_id, 'name', f.name,
                   'category', f.category, 'cabinet_type', f.cabinet_type, 'width_mm', f.width_mm, 'height_mm', f.height_mm,
                   'depth_mm', f.depth_mm, 'config', f.config, 'engine_version', f.engine_version,
                   'position_x_mm', f.position_x_mm, 'position_y_mm', f.position_y_mm, 'elevation_mm', f.elevation_mm,
                   'rotation_deg', f.rotation_deg, 'allow_overlap', f.allow_overlap) order by f.sort_order, f.id)
          from public.furniture_items f where f.room_id = r.id and f.position_x_mm is not null), '[]'::jsonb),
        'countertops', coalesce((
          select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'position_x_mm', c.position_x_mm,
                   'position_y_mm', c.position_y_mm, 'elevation_mm', c.elevation_mm, 'rotation_deg', c.rotation_deg,
                   'length_mm', c.length_mm, 'depth_mm', c.depth_mm, 'thickness_mm', c.thickness_mm,
                   'overhang_front_mm', c.overhang_front_mm, 'overhang_back_mm', c.overhang_back_mm,
                   'overhang_left_mm', c.overhang_left_mm, 'overhang_right_mm', c.overhang_right_mm,
                   'material_id', c.material_id, 'cabinet_ids', c.cabinet_ids) order by c.sort_order, c.id)
          from public.countertops c where c.room_id = r.id), '[]'::jsonb)
      ) order by r.sort_order, r.id)
      from public.rooms r where r.project_id = target_project_id and r.deleted_at is null
    ), '[]'::jsonb)
  );
$$;
