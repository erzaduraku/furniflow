-- Integration test for the room builder RPCs (create_room, save_room_layout) under RLS.
-- Run the whole file as one statement (Supabase SQL editor or MCP execute_sql) after the
-- `room_builder` migration. Like rls_access_test.sql it ALWAYS raises at the end so everything rolls back.
-- The final error message is the report: "ROOM BUILDER TEST PASSED (n checks)" or a list of failures.

do $$
declare
  org_id uuid;
  admin_id uuid := gen_random_uuid();
  designer_id uuid := gen_random_uuid();
  viewer_id uuid := gen_random_uuid();
  client_id uuid := gen_random_uuid();
  cust uuid; proj uuid; other_proj uuid; rid uuid; other_room uuid;
  w1 uuid := gen_random_uuid(); w2 uuid := gen_random_uuid(); w3 uuid := gen_random_uuid(); w4 uuid := gen_random_uuid();
  w5 uuid := gen_random_uuid();
  door_id uuid := gen_random_uuid(); ob_id uuid := gen_random_uuid();
  walls jsonb; openings jsonb; obstacles jsonb;
  v1 timestamptz; v2 timestamptz; v3 timestamptz;
  n bigint;
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values
    (admin_id,    '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rb-admin@test.invalid', '{}', now(), now()),
    (designer_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rb-designer@test.invalid', '{}', now(), now()),
    (viewer_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rb-viewer@test.invalid', '{}', now(), now()),
    (client_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rb-client@test.invalid', '{}', now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, designer_id, viewer_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (designer_id, 'employee'), (viewer_id, 'employee'), (client_id, 'client')) v(u, k)
  join public.roles r on r.key = v.k;

  insert into public.customers (organization_id, first_name, last_name, name) values (org_id, 'Room', 'Builder', 'x') returning id into cust;
  insert into public.projects (customer_id, name) values (cust, 'Room builder test') returning id into proj;
  insert into public.projects (customer_id, name) values (cust, 'Other project') returning id into other_proj;
  insert into public.project_members (project_id, user_id, member_role) values (proj, designer_id, 'designer'), (proj, viewer_id, 'viewer');
  insert into public.client_shares (project_id, client_id) values (proj, client_id);
  insert into public.rooms (project_id, name, ceiling_height_mm) values (other_proj, 'Other', 2500) returning id into other_room;
  insert into public.walls (id, room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm) values (w5, other_room, 0, 0, 0, 1000, 0);

  walls := jsonb_build_array(
    jsonb_build_object('id', w1, 'sequence', 0, 'name', 'Window wall', 'start_x_mm', 0, 'start_y_mm', 0, 'end_x_mm', 4000, 'end_y_mm', 0, 'thickness_mm', 100, 'height_mm', null),
    jsonb_build_object('id', w2, 'sequence', 1, 'name', null, 'start_x_mm', 4000, 'start_y_mm', 0, 'end_x_mm', 4000, 'end_y_mm', 3000, 'thickness_mm', 100, 'height_mm', null),
    jsonb_build_object('id', w3, 'sequence', 2, 'name', null, 'start_x_mm', 4000, 'start_y_mm', 3000, 'end_x_mm', 0, 'end_y_mm', 3000, 'thickness_mm', 100, 'height_mm', null),
    jsonb_build_object('id', w4, 'sequence', 3, 'name', null, 'start_x_mm', 0, 'start_y_mm', 3000, 'end_x_mm', 0, 'end_y_mm', 0, 'thickness_mm', 100, 'height_mm', null));
  openings := jsonb_build_array(jsonb_build_object('id', door_id, 'wall_id', w1, 'opening_type', 'door', 'offset_mm', 500,
    'width_mm', 900, 'height_mm', 2100, 'sill_height_mm', 0, 'swing', 'left', 'properties', '{"opens":"inward"}'::jsonb));
  obstacles := jsonb_build_array(jsonb_build_object('id', ob_id, 'wall_id', w2, 'obstacle_type', 'water_connection', 'label', null,
    'x_mm', 100, 'y_mm', 0, 'z_mm', 500, 'width_mm', 100, 'depth_mm', 60, 'height_mm', 100, 'rotation_deg', 0, 'properties', '{}'::jsonb));

  -- ---------------------------------------------------------------- designer creates and saves
  perform set_config('request.jwt.claims', json_build_object('sub', designer_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  rid := public.create_room(proj, 'Kitchen', 'kitchen', 2600, walls);
  checks := checks + 1;
  select count(*) into n from public.walls w where w.room_id = rid;
  if n <> 4 then failures := failures || format('create_room created %s/4 walls', n); end if;

  select r.updated_at into v1 from public.rooms r where r.id = rid;
  v2 := public.save_room_layout(rid, v1, 'Kitchen', 'kitchen', 2600, walls, openings, obstacles);
  checks := checks + 1;
  select count(*) into n from public.room_openings where wall_id = w1;
  if n <> 1 then failures := failures || 'designer could not save openings'::text; end if;

  checks := checks + 1;
  v3 := public.save_room_layout(rid, v2, 'Kitchen', 'kitchen', 2600, walls, openings, obstacles);
  select (select count(*) from public.walls w where w.room_id = rid)
       + (select count(*) from public.room_openings where wall_id in (w1, w2, w3, w4))
       + (select count(*) from public.room_obstacles o where o.room_id = rid) into n;
  if n <> 6 then failures := failures || format('repeated save produced %s rows (expected 6)', n); end if;

  checks := checks + 1;
  begin
    -- Within one transaction now() is constant, so an older token stands in for a concurrent save.
    perform public.save_room_layout(rid, '2000-01-01', 'Kitchen', 'kitchen', 2600, walls, '[]', '[]');
    failures := failures || 'stale save accepted'::text;
  exception when serialization_failure then null; end;

  checks := checks + 1;
  begin
    perform public.save_room_layout(rid, v3, 'Kitchen', 'kitchen', 2600,
      walls || jsonb_build_array(jsonb_build_object('id', w5, 'sequence', 4, 'start_x_mm', 0, 'start_y_mm', 0, 'end_x_mm', 10, 'end_y_mm', 0, 'thickness_mm', 100)),
      '[]', '[]');
    failures := failures || 'wall of another room accepted'::text;
  -- 23514 when the caller can see the other room; 42501 (RLS) when it cannot. Either way nothing is written.
  exception when check_violation or insufficient_privilege then null; end;

  checks := checks + 1;
  begin
    perform public.save_room_layout(rid, v3, 'Kitchen', 'kitchen', 2600,
      walls, jsonb_build_array(jsonb_set(openings -> 0, '{offset_mm}', '-5')), '[]');
    failures := failures || 'negative opening offset accepted'::text;
  exception when check_violation then null; end;

  -- removing the door and an obstacle deletes them; renumbering sequences works (deferred unique)
  checks := checks + 1;
  v3 := public.save_room_layout(rid, v3, 'Kitchen v2', 'kitchen', 2700,
    jsonb_build_array(walls -> 1 || '{"sequence":0}', walls -> 2 || '{"sequence":1}', walls -> 3 || '{"sequence":2}', walls -> 0 || '{"sequence":3}'),
    '[]', '[]');
  select count(*) into n from public.room_openings where wall_id = w1;
  if n <> 0 then failures := failures || 'removed opening still stored'::text; end if;
  checks := checks + 1;
  if (select sequence from public.walls where id = w1) <> 3 then failures := failures || 'wall sequence not renumbered'::text; end if;

  execute 'reset role';

  -- ---------------------------------------------------------------- viewer and client cannot save
  perform set_config('request.jwt.claims', json_build_object('sub', viewer_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    perform public.save_room_layout(rid, v3, 'Hacked', 'kitchen', 2600, walls, '[]', '[]');
    failures := failures || 'viewer saved a room'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    perform public.create_room(proj, 'Viewer room', 'other', 2600, '[]');
    failures := failures || 'viewer created a room'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', client_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  select count(*) into n from public.walls w where w.room_id = rid;
  if n <> 4 then failures := failures || 'client cannot read walls of shared project'::text; end if;
  checks := checks + 1;
  begin
    perform public.save_room_layout(rid, v3, 'Client', 'kitchen', 2600, walls, '[]', '[]');
    failures := failures || 'client saved a room'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ---------------------------------------------------------------- report (always rolls back)
  if cardinality(failures) = 0 then
    raise exception 'ROOM BUILDER TEST PASSED (% checks)', checks;
  else
    raise exception 'ROOM BUILDER TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
  end if;
end;
$$;
