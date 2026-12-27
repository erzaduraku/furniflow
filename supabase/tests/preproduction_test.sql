-- Pre-production gate, payments, client requests and "go back to the approved version".
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/preproduction_test.sql`,
-- the SQL editor or MCP execute_sql). It ALWAYS raises an exception at the end so the transaction rolls back; the final
-- error message is the report.

do $$
declare
  org_id uuid;
  admin_id uuid := gen_random_uuid();
  emp_id   uuid := gen_random_uuid();
  cli_id   uuid := gen_random_uuid();
  cust_id  uuid;
  proj_id  uuid;
  room_id  uuid;
  cab_id   uuid;
  snap_id  uuid;
  order_id uuid;
  review1  uuid;
  n        int;
  ok       boolean;
  checks   int := 0;
  failures text[] := '{}';
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pp-admin@test.invalid', '{}', now(), now(), now()),
    (emp_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pp-emp@test.invalid',   '{}', now(), now(), now()),
    (cli_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pp-cli@test.invalid',   '{}', now(), now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, emp_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp_id, 'employee'), (cli_id, 'client')) x(u, k)
  join public.roles r on r.key = x.k;
  insert into public.customers (organization_id, first_name, last_name, name) values (org_id, 'Test', 'Prep', 'Test Prep') returning id into cust_id;
  insert into public.projects (customer_id, name) values (cust_id, 'Prep test') returning id into proj_id;
  insert into public.project_members (project_id, user_id, member_role) values (proj_id, emp_id, 'designer');
  insert into public.client_shares (project_id, client_id) values (proj_id, cli_id);
  insert into public.rooms (project_id, name, ceiling_height_mm) values (proj_id, 'Kitchen', 2600) returning id into room_id;
  insert into public.walls (room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm) values (room_id, 0, 0, 0, 4000, 0);
  insert into public.furniture_items (project_id, room_id, category, cabinet_type, name, width_mm, height_mm, depth_mm, config, engine_version, position_x_mm, position_y_mm)
    values (proj_id, room_id, 'base', 'base_single_door', 'K1', 600, 820, 560, '{}', 1, 0, 0) returning id into cab_id;

  -- publish and approve version 1
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  review1 := public.publish_design_review(proj_id);
  perform public.decide_design_review(review1, 'approved', null, cli_id);

  insert into public.manufacturing_snapshots (project_id, project_version, input_hash, calculation_version, engine_version, status, settings, result, created_by)
    values (proj_id, 1, 'hash-prep-1', 1, 1, 'ready', '{}', '{}', admin_id) returning id into snap_id;

  -- ---------------------------------------------------------------- employee (designer)
  perform set_config('request.jwt.claims', json_build_object('sub', emp_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1;
  begin
    insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by)
      values (proj_id, snap_id, 'hash-prep-1', emp_id);
    failures := failures || 'order created without the checklist'::text;
  exception when check_violation then
    if sqlerrm <> 'The pre-production check is not complete' then failures := failures || format('order refused for another reason: %s', sqlerrm); end if;
  end;

  insert into public.preproduction_checks (project_id, item, done_at) values
    (proj_id, 'measured', now()), (proj_id, 'appliances', now()), (proj_id, 'installer_plan', now()), (proj_id, 'materials', now());
  checks := checks + 1;
  if (select count(*) from public.preproduction_checks c where c.project_id = proj_id and c.done_by = emp_id) <> 4 then
    failures := failures || 'done_by was not recorded'::text;
  end if;
  checks := checks + 1;
  begin
    insert into public.preproduction_checks (project_id, item, done_at, note) values (proj_id, 'override', now(), 'x');
    failures := failures || 'employee could override'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by)
      values (proj_id, snap_id, 'hash-prep-1', emp_id);
    failures := failures || 'order created without the deposit'::text;
  exception when check_violation then
    if sqlerrm <> 'The pre-production check is not complete' then failures := failures || format('order refused for another reason: %s', sqlerrm); end if;
  end;
  checks := checks + 1;
  begin
    insert into public.project_payments (project_id, kind, percent, amount, paid_date, method)
      values (proj_id, 'deposit', 30, 100, current_date, 'cash');
    failures := failures || 'employee could record a payment'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.project_payments (project_id, kind, percent, amount, paid_date, method)
    values (proj_id, 'deposit', 30, 100, current_date, 'cash');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', emp_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by)
    values (proj_id, snap_id, 'hash-prep-1', emp_id) returning id into order_id;
  -- A check that is taken back after the order was created still blocks the start.
  update public.preproduction_checks set done_at = null where project_id = proj_id and item = 'materials';
  checks := checks + 1;
  begin
    update public.production_orders set status = 'materials_preparation' where id = order_id;
    failures := failures || 'production started without the checklist'::text;
  exception when check_violation then null; end;
  update public.preproduction_checks set done_at = now() where project_id = proj_id and item = 'materials';
  checks := checks + 1;
  if (select count(*) from public.project_payments) <> 0 then failures := failures || 'employee reads payments'::text; end if;
  checks := checks + 1;
  if public.project_deposit_paid_on(proj_id) is distinct from current_date then
    failures := failures || 'employee does not learn the deposit is paid'::text;
  end if;
  perform public.request_from_client(proj_id, 'appliances', 'Na dergoni modelin e furres.');

  -- ---------------------------------------------------------------- client
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', cli_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  select (select count(*) from public.preproduction_checks) + (select count(*) from public.project_payments) into n;
  if n <> 0 then failures := failures || 'client reads internal tables'::text; end if;
  checks := checks + 1;
  if (select count(*) from public.portal_project_payments(proj_id)) <> 1 then failures := failures || 'client does not see the payment plan'::text; end if;
  checks := checks + 1;
  if public.project_design_current(proj_id) is not null then failures := failures || 'client reads the live design'::text; end if;
  checks := checks + 1;
  if not exists (select 1 from public.notifications where project_id = proj_id and type = 'preproduction_request') then
    failures := failures || 'client was not asked'::text;
  end if;
  checks := checks + 1;
  begin
    perform public.restore_approved_design(review1);
    failures := failures || 'client restored a design'::text;
  exception when insufficient_privilege then null; end;

  -- ---------------------------------------------------------------- change after approval
  execute 'reset role';
  update public.furniture_items set width_mm = 800 where id = cab_id;
  perform set_config('request.jwt.claims', json_build_object('sub', emp_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    update public.production_orders set status = 'materials_preparation' where id = order_id;
    failures := failures || 'production started with a pending change'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by)
      values (proj_id, snap_id, 'hash-prep-1', emp_id);
    failures := failures || 'order created with a pending change'::text;
  exception when check_violation then null; end;
  perform public.publish_design_review(proj_id);

  perform public.restore_approved_design(review1);
  checks := checks + 1;
  select approval_current into ok from public.project_design_state(proj_id);
  if not coalesce(ok, false) or (select width_mm from public.furniture_items where id = cab_id) <> 600 then
    failures := failures || 'restore did not bring back the approved design'::text;
  end if;
  update public.production_orders set status = 'materials_preparation' where id = order_id;
  checks := checks + 1;
  if (select status from public.production_orders where id = order_id) <> 'materials_preparation' then
    failures := failures || 'complete checklist did not allow the start'::text;
  end if;
  execute 'reset role';
  checks := checks + 1;
  if has_function_privilege('authenticated', 'private.assert_production_ready(uuid)', 'execute') then
    failures := failures || 'users can call the gate directly'::text;
  end if;

  if cardinality(failures) = 0 then
    raise exception 'PREPRODUCTION TEST PASSED (% checks)', checks;
  else
    raise exception 'PREPRODUCTION TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
  end if;
end;
$$;
