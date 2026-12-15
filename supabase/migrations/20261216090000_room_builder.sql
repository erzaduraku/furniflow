-- 2D room builder: missing fields and a transactional save for the room editor. Additive only.
--
-- Coordinate convention (integer millimeters, see features/rooms/calculations/coordinates.ts):
--   * Room plan origin is arbitrary; x grows to the right, y grows downwards (as on screen).
--   * Walls form one closed loop ordered by `sequence`; start/end points are the INNER face of the wall,
--     the thickness extends outwards. wall[i].end = wall[i+1].start.
--   * Openings: `offset_mm` = distance from the wall start to the opening's near edge, along the wall.
--   * Obstacles with `wall_id`: x_mm = distance from the wall start to the object's near edge along the wall,
--     y_mm = distance from the wall's inner face into the room, z_mm = height above the floor, rotation follows the wall.
--   * Obstacles without `wall_id`: (x_mm, y_mm) = centre in room coordinates, rotation_deg clockwise.

-- ---------------------------------------------------------------------------- walls: optional name
alter table public.walls
  add column if not exists name text check (name is null or char_length(name) between 1 and 100);

-- Sequences are renumbered when walls are split or removed; check uniqueness at commit.
alter table public.walls drop constraint if exists walls_room_sequence_key;
alter table public.walls
  add constraint walls_room_sequence_key unique (room_id, sequence) deferrable initially deferred;

-- ---------------------------------------------------------------------------- obstacles: water and drainage
alter table public.room_obstacles drop constraint if exists room_obstacles_obstacle_type_check;
alter table public.room_obstacles
  add constraint room_obstacles_obstacle_type_check check (obstacle_type in (
    'column', 'beam', 'pipe', 'radiator', 'socket', 'switch', 'vent', 'window_sill',
    'water_connection', 'drainage', 'other'));

comment on column public.room_obstacles.x_mm is
  'Wall-mounted (wall_id set): offset from the wall start along the wall. Otherwise: centre x in room coordinates.';
comment on column public.room_obstacles.y_mm is
  'Wall-mounted (wall_id set): distance from the wall inner face into the room. Otherwise: centre y in room coordinates.';

-- ---------------------------------------------------------------------------- save_room_layout
-- Replaces the walls, openings and obstacles of one room with the given lists in one transaction.
-- Rows are matched by id (client-generated UUIDs), so repeated saves never duplicate records; rows
-- missing from the lists are deleted. Unchanged rows are not rewritten.
-- SECURITY INVOKER: RLS and triggers apply to the caller.
-- Errors: 40001 room changed since p_expected_updated_at, P0002 room missing/archived,
-- 42501 caller may not edit, 23514 an id belongs to another room.
create or replace function public.save_room_layout(
  p_room_id uuid,
  p_expected_updated_at timestamptz,
  p_name text,
  p_room_type text,
  p_ceiling_height_mm integer,
  p_walls jsonb,
  p_openings jsonb,
  p_obstacles jsonb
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
  update public.rooms
  set name = p_name, room_type = p_room_type, ceiling_height_mm = p_ceiling_height_mm, updated_at = now()
  where id = p_room_id and deleted_at is null and updated_at = p_expected_updated_at
  returning updated_at into new_updated_at;

  if new_updated_at is null then
    select r.updated_at into current_updated_at from public.rooms r where r.id = p_room_id and r.deleted_at is null;
    if current_updated_at is null then
      raise exception 'Room not found' using errcode = 'no_data_found';
    elsif current_updated_at <> p_expected_updated_at then
      raise exception 'The room was changed by someone else' using errcode = 'serialization_failure';
    else
      raise exception 'Not allowed to edit this room' using errcode = 'insufficient_privilege';
    end if;
  end if;

  p_walls := coalesce(p_walls, '[]');
  p_openings := coalesce(p_openings, '[]');
  p_obstacles := coalesce(p_obstacles, '[]');

  -- Ids must be present and new or already belong to this room (never touch another room's rows);
  -- openings must reference a wall of the layout.
  if exists (select 1 from jsonb_array_elements(p_walls || p_openings || p_obstacles) e where (e ->> 'id') is null)
     or exists (select 1 from public.walls w where w.room_id <> p_room_id
                  and w.id in (select (e ->> 'id')::uuid from jsonb_array_elements(p_walls) e))
     or exists (select 1 from public.room_obstacles o where o.room_id <> p_room_id
                  and o.id in (select (e ->> 'id')::uuid from jsonb_array_elements(p_obstacles) e))
     or exists (select 1 from public.room_openings o join public.walls w on w.id = o.wall_id
                where w.room_id <> p_room_id
                  and o.id in (select (e ->> 'id')::uuid from jsonb_array_elements(p_openings) e))
     or exists (select 1 from jsonb_array_elements(p_openings) e
                where not (p_walls @> jsonb_build_array(jsonb_build_object('id', e ->> 'wall_id'))))
  then
    raise exception 'Layout references another room' using errcode = 'check_violation';
  end if;

  delete from public.room_obstacles o
  where o.room_id = p_room_id
    and not (p_obstacles @> jsonb_build_array(jsonb_build_object('id', o.id::text)));
  delete from public.room_openings o
  using public.walls w
  where w.id = o.wall_id and w.room_id = p_room_id
    and not (p_openings @> jsonb_build_array(jsonb_build_object('id', o.id::text)));
  delete from public.walls w
  where w.room_id = p_room_id
    and not (p_walls @> jsonb_build_array(jsonb_build_object('id', w.id::text)));

  insert into public.walls as w (id, room_id, sequence, name, start_x_mm, start_y_mm, end_x_mm, end_y_mm, thickness_mm, height_mm)
  select x.id, p_room_id, x.sequence, x.name, x.start_x_mm, x.start_y_mm, x.end_x_mm, x.end_y_mm, x.thickness_mm, x.height_mm
  from jsonb_to_recordset(p_walls) as x(
      id uuid, sequence integer, name text, start_x_mm integer, start_y_mm integer,
      end_x_mm integer, end_y_mm integer, thickness_mm integer, height_mm integer)
  on conflict (id) do update set
    sequence = excluded.sequence, name = excluded.name,
    start_x_mm = excluded.start_x_mm, start_y_mm = excluded.start_y_mm,
    end_x_mm = excluded.end_x_mm, end_y_mm = excluded.end_y_mm,
    thickness_mm = excluded.thickness_mm, height_mm = excluded.height_mm
  where (w.sequence, w.name, w.start_x_mm, w.start_y_mm, w.end_x_mm, w.end_y_mm, w.thickness_mm, w.height_mm)
    is distinct from (excluded.sequence, excluded.name, excluded.start_x_mm, excluded.start_y_mm,
                      excluded.end_x_mm, excluded.end_y_mm, excluded.thickness_mm, excluded.height_mm);

  -- wall_id of an opening is immutable: an opening moved to another wall is replaced.
  delete from public.room_openings o
  using jsonb_to_recordset(p_openings) as x(
      id uuid, wall_id uuid, opening_type text, offset_mm integer, width_mm integer, height_mm integer,
      sill_height_mm integer, swing text, properties jsonb)
  where o.id = x.id and o.wall_id <> x.wall_id;

  insert into public.room_openings as o (id, wall_id, opening_type, offset_mm, width_mm, height_mm, sill_height_mm, swing, properties)
  select x.id, x.wall_id, x.opening_type, x.offset_mm, x.width_mm, x.height_mm, x.sill_height_mm, x.swing,
         coalesce(x.properties, '{}')
  from jsonb_to_recordset(p_openings) as x(
      id uuid, wall_id uuid, opening_type text, offset_mm integer, width_mm integer, height_mm integer,
      sill_height_mm integer, swing text, properties jsonb)
  on conflict (id) do update set
    opening_type = excluded.opening_type, offset_mm = excluded.offset_mm, width_mm = excluded.width_mm,
    height_mm = excluded.height_mm, sill_height_mm = excluded.sill_height_mm, swing = excluded.swing,
    properties = excluded.properties
  where (o.opening_type, o.offset_mm, o.width_mm, o.height_mm, o.sill_height_mm, o.swing, o.properties)
    is distinct from (excluded.opening_type, excluded.offset_mm, excluded.width_mm, excluded.height_mm,
                      excluded.sill_height_mm, excluded.swing, excluded.properties);

  insert into public.room_obstacles as o
    (id, room_id, wall_id, obstacle_type, label, x_mm, y_mm, z_mm, width_mm, depth_mm, height_mm, rotation_deg, properties)
  select x.id, p_room_id, x.wall_id, x.obstacle_type, x.label, x.x_mm, x.y_mm, x.z_mm, x.width_mm, x.depth_mm,
         x.height_mm, x.rotation_deg, coalesce(x.properties, '{}')
  from jsonb_to_recordset(p_obstacles) as x(
      id uuid, wall_id uuid, obstacle_type text, label text, x_mm integer, y_mm integer, z_mm integer,
      width_mm integer, depth_mm integer, height_mm integer, rotation_deg numeric, properties jsonb)
  on conflict (id) do update set
    wall_id = excluded.wall_id, obstacle_type = excluded.obstacle_type, label = excluded.label,
    x_mm = excluded.x_mm, y_mm = excluded.y_mm, z_mm = excluded.z_mm, width_mm = excluded.width_mm,
    depth_mm = excluded.depth_mm, height_mm = excluded.height_mm, rotation_deg = excluded.rotation_deg,
    properties = excluded.properties
  where (o.wall_id, o.obstacle_type, o.label, o.x_mm, o.y_mm, o.z_mm, o.width_mm, o.depth_mm, o.height_mm,
         o.rotation_deg, o.properties)
    is distinct from (excluded.wall_id, excluded.obstacle_type, excluded.label, excluded.x_mm, excluded.y_mm,
                      excluded.z_mm, excluded.width_mm, excluded.depth_mm, excluded.height_mm, excluded.rotation_deg,
                      excluded.properties);

  return new_updated_at;
end;
$$;

-- ---------------------------------------------------------------------------- create_room
-- Creates a room with its initial walls in one transaction. Returns the new room id.
create or replace function public.create_room(
  p_project_id uuid,
  p_name text,
  p_room_type text,
  p_ceiling_height_mm integer,
  p_walls jsonb default '[]'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
  new_updated_at timestamptz;
begin
  insert into public.rooms (project_id, name, room_type, ceiling_height_mm, sort_order, created_by)
  values (
    p_project_id, p_name, p_room_type, p_ceiling_height_mm,
    coalesce((select max(r.sort_order) + 1 from public.rooms r where r.project_id = p_project_id), 0),
    (select auth.uid()))
  returning id, updated_at into new_id, new_updated_at;

  perform public.save_room_layout(new_id, new_updated_at, p_name, p_room_type, p_ceiling_height_mm, p_walls, '[]', '[]');
  return new_id;
end;
$$;

revoke all on function public.save_room_layout(uuid, timestamptz, text, text, integer, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_room_layout(uuid, timestamptz, text, text, integer, jsonb, jsonb, jsonb) to authenticated;
revoke all on function public.create_room(uuid, text, text, integer, jsonb) from public, anon;
grant execute on function public.create_room(uuid, text, text, integer, jsonb) to authenticated;
