-- Room default materials (rooms.material_defaults): save_room_layout writes them in the layout transaction, the design
-- snapshot carries them (so a change after approval marks the design as changed) and rooms without defaults hash
-- exactly as before. Run the whole file as one statement
-- (`npx supabase db query --linked -f supabase/tests/room_material_defaults_test.sql`, the SQL editor or MCP
-- execute_sql). It creates throwaway users and data, then ALWAYS raises an exception so the transaction rolls back and
-- nothing is left behind. The final error message is the report.

do $$
declare
  org_id uuid;
  admin_id uuid := gen_random_uuid();
  emp1_id  uuid := gen_random_uuid();
  cli1_id  uuid := gen_random_uuid();
  cust1 uuid; proj1 uuid; room1 uuid; rev1 uuid;
  hash_before text; stamp timestamptz; snap jsonb;
  ok boolean; changed text;
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'md-admin@test.invalid', '{}', now(), now(), now()),
    (emp1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'md-emp1@test.invalid',  '{}', now(), now(), now()),
    (cli1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'md-cli1@test.invalid',  '{}', now(), now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, emp1_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp1_id, 'employee'), (cli1_id, 'client')) x(u, k)
  join public.roles r on r.key = x.k;

  insert into public.customers (organization_id, first_name, last_name, name) values (org_id, 'Material', 'Defaults', 'x') returning id into cust1;
  insert into public.projects (customer_id, code, name) values (cust1, 'MD-P1', 'Kitchen MD') returning id into proj1;
  update public.projects set status = 'designing' where id = proj1;
  insert into public.project_members (project_id, user_id, member_role) values (proj1, emp1_id, 'designer');
  insert into public.client_shares (project_id, client_id) values (proj1, cli1_id);
  insert into public.rooms (project_id, name, ceiling_height_mm) values (proj1, 'Kitchen', 2600) returning id into room1;
  insert into public.walls (room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm) values
    (room1, 0, 0, 0, 4000, 0), (room1, 1, 4000, 0, 4000, 3000), (room1, 2, 4000, 3000, 0, 3000), (room1, 3, 0, 3000, 0, 0);

  -- ================================================================ hash compatibility (rooms without defaults)
  checks := checks + 1;
  snap := private.project_design_snapshot(proj1);
  if (snap -> 'rooms' -> 0 -> 'room') ? 'material_defaults' then
    failures := failures || 'snapshot carries material_defaults for a room without any (old approvals would look changed)'::text;
  end if;
  hash_before := private.project_design_hash(proj1);

  checks := checks + 1;
  begin
    update public.rooms set material_defaults = '{"roof": "preview:oak"}' where id = room1;
    failures := failures || 'unknown material_defaults key accepted'::text;
  exception when check_violation then null; end;

  -- ================================================================ employee publishes, client approves
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  rev1 := public.publish_design_review(proj1, null, 'Proposal');
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.decide_design_review(rev1, 'approved', null);
  execute 'reset role';

  checks := checks + 1;
  select approval_current into ok from public.project_design_state(proj1);
  if not ok then failures := failures || 'approval not current right after approval'::text; end if;

  -- ================================================================ employee: old 8-argument call leaves defaults unchanged
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select updated_at into stamp from public.rooms where id = room1;
  perform public.save_room_layout(
    p_project_id => proj1, p_room_id => room1, p_cabinets => '[]', p_countertops => '[]', p_objects => '[]',
    p_deleted_cabinet_ids => '{}', p_deleted_countertop_ids => '{}', p_deleted_object_ids => '{}');
  checks := checks + 1;
  if (select material_defaults from public.rooms where id = room1) <> '{}'::jsonb
     or (select updated_at from public.rooms where id = room1) <> stamp then
    failures := failures || 'save without p_material_defaults touched the room'::text;
  end if;

  -- ================================================================ employee: defaults saved with the layout
  perform public.save_room_layout(proj1, room1, '[]', '[]', '[]', '{}', '{}', '{}', '{"front": "preview:oak", "countertop": "punetoria:evora-beton"}');
  checks := checks + 1;
  if (select material_defaults from public.rooms where id = room1) <> '{"front": "preview:oak", "countertop": "punetoria:evora-beton"}'::jsonb then
    failures := failures || 'save_room_layout did not store the room defaults'::text;
  end if;

  checks := checks + 1;
  select design_changed, approval_current into changed, ok from public.project_design_state(proj1);
  if ok or changed <> 'true' then failures := failures || 'changing room materials after approval not detected'::text; end if;

  -- The same defaults again: the room row is not rewritten.
  select updated_at into stamp from public.rooms where id = room1;
  perform public.save_room_layout(proj1, room1, '[]', '[]', '[]', '{}', '{}', '{}', '{"countertop": "punetoria:evora-beton", "front": "preview:oak"}');
  checks := checks + 1;
  if (select updated_at from public.rooms where id = room1) <> stamp then
    failures := failures || 'unchanged defaults rewrote the room row'::text;
  end if;

  checks := checks + 1;
  begin
    perform public.save_room_layout(proj1, room1, '[]', '[]', '[]', '{}', '{}', '{}', '["front"]');
    failures := failures || 'non-object material defaults accepted'::text;
  exception when invalid_parameter_value then null; end;

  -- Back to no defaults: the design hashes exactly as approved again.
  perform public.save_room_layout(proj1, room1, '[]', '[]', '[]', '{}', '{}', '{}', '{}');
  execute 'reset role';
  checks := checks + 1;
  if private.project_design_hash(proj1) <> hash_before then
    failures := failures || 'clearing the defaults does not restore the approved design hash'::text;
  end if;

  -- ================================================================ client: cannot write room defaults
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    perform public.save_room_layout(proj1, room1, '[]', '[]', '[]', '{}', '{}', '{}', '{"front": "preview:walnut"}');
    failures := failures || 'client saved room material defaults'::text;
  exception when insufficient_privilege or check_violation then null; end;
  execute 'reset role';

  -- ---------------------------------------------------------------- report (always rolls back)
  if cardinality(failures) = 0 then
    raise exception 'ROOM MATERIAL DEFAULTS TEST PASSED (% checks)', checks;
  else
    raise exception 'ROOM MATERIAL DEFAULTS TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
  end if;
end;
$$;
