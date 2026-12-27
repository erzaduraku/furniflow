-- Quotations & production: constraints, triggers and RLS against the real database.
-- Run the whole file as one statement (`npx supabase db query --remote -f supabase/tests/quotation_production_test.sql`,
-- the SQL editor or MCP execute_sql). It creates throwaway users and data, then ALWAYS raises an exception so the
-- transaction rolls back and nothing is left behind. The final error message is the report.

do $$
declare
  org_id uuid;
  admin_id uuid := gen_random_uuid();
  emp1_id  uuid := gen_random_uuid();
  emp2_id  uuid := gen_random_uuid();
  cli1_id  uuid := gen_random_uuid();
  cust1 uuid; proj1 uuid; proj2 uuid; snap_ok uuid; snap_blocked uuid;
  q1 uuid; q2 uuid; q3 uuid; o1 uuid; o2 uuid; t1 uuid; t2 uuid; i1 uuid;
  qnum text; v int; ts timestamptz; txt text; n bigint;
  items jsonb; header jsonb;
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qp-admin@test.invalid', '{"full_name":"QP Admin"}', now(), now()),
    (emp1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qp-emp1@test.invalid',  '{}', now(), now()),
    (emp2_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qp-emp2@test.invalid',  '{}', now(), now()),
    (cli1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qp-cli1@test.invalid',  '{}', now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, emp1_id, emp2_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp1_id, 'employee'), (emp2_id, 'employee'), (cli1_id, 'client')) x(u, k)
  join public.roles r on r.key = x.k;

  insert into public.customers (organization_id, first_name, last_name, name) values (org_id, 'Quote', 'Customer', 'x') returning id into cust1;
  insert into public.projects (customer_id, code, name) values (cust1, 'QP-P1', 'Kitchen QP') returning id into proj1;
  insert into public.projects (customer_id, code, name) values (cust1, 'QP-P2', 'Wardrobe QP') returning id into proj2;
  update public.projects set status = 'designing' where id = proj1;
  update public.projects set status = 'waiting_for_client_approval' where id = proj1;
  update public.projects set status = 'approved' where id = proj1;
  insert into public.project_members (project_id, user_id, member_role) values (proj1, emp1_id, 'designer');
  -- Stage changes below are not about the pre-production gate (see preproduction_test.sql).
  insert into public.preproduction_checks (project_id, item, done_at, note) values (proj1, 'override', now(), 'test');
  insert into public.client_shares (project_id, client_id) values (proj1, cli1_id);
  insert into public.manufacturing_snapshots (project_id, project_version, input_hash, calculation_version, engine_version, status, settings, result, created_by)
    values (proj1, 3, 'hash-ready-1', 1, 1, 'ready', '{}', '{}', admin_id) returning id into snap_ok;
  insert into public.manufacturing_snapshots (project_id, project_version, input_hash, calculation_version, engine_version, status, settings, result, created_by)
    values (proj1, 3, 'hash-blocked', 1, 1, 'blocked', '{}', '{}', admin_id) returning id into snap_blocked;

  items := jsonb_build_array(
    jsonb_build_object('id', gen_random_uuid(), 'position', 0, 'description', 'White board', 'category', 'boards', 'quantity', '3',
      'unit', 'sheet', 'unit_price', '19.99', 'total_price', '59.97', 'source_reference', 'bom:board|w', 'unit_cost', '12.5', 'cost_total', '37.50'),
    jsonb_build_object('id', gen_random_uuid(), 'position', 1, 'description', 'Edge banding', 'category', 'edge_banding', 'quantity', '24.346',
      'unit', 'm', 'unit_price', '0.44', 'total_price', '10.71', 'source_reference', 'bom:band', 'unit_cost', '0.35', 'cost_total', '8.52'));
  header := jsonb_build_object('currency', 'EUR', 'subtotal', '70.68', 'discount_type', 'percent', 'discount_value', '10', 'discount', '7.07',
    'tax_rate', '18', 'tax_amount', '11.45', 'total_amount', '75.06', 'pricing_complete', true, 'valid_until', (current_date + 30)::text,
    'notes', 'Customer note', 'manufacturing_snapshot_id', snap_ok, 'source_project_version', 3);

  -- ================================================================ admin: quotations
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  q1 := public.create_quotation(proj1, header, items, '{"pricing":{"marginPct":"25"},"cost_total":"46.02","internal_notes":"secret rebate"}');
  select quotation_number, version_number into qnum, v from public.quotations where id = q1;
  checks := checks + 1;
  if qnum !~ '^Q[0-9]{2}-[0-9]{4}$' or v <> 1 or (select customer_id from public.quotations where id = q1) <> cust1 then
    failures := failures || format('quotation number/version/customer wrong: %s v%s', qnum, v);
  end if;
  checks := checks + 1;
  if (select count(*) from public.quotation_items where quotation_id = q1) <> 2 or (select count(*) from public.quotation_item_costs where quotation_id = q1) <> 2 then
    failures := failures || 'items or internal costs not stored'::text;
  end if;
  -- The app leaves change_summary out when there is none.
  checks := checks + 1;
  if header ? 'change_summary' or (select change_summary from public.quotations where id = q1) is not null then
    failures := failures || 'quotation without change_summary not created with SQL NULL'::text;
  end if;
  -- The same for the cost source of a line without a known cost.
  checks := checks + 1;
  if exists (select 1 from public.quotation_item_costs where quotation_id = q1 and cost_source is not null) then
    failures := failures || 'line without cost_source not stored with SQL NULL'::text;
  end if;

  checks := checks + 1;
  begin
    perform public.create_quotation(proj1, header || '{"subtotal":"80.00","total_amount":"84.96","discount":"8.00","tax_amount":"12.96"}', jsonb_set(jsonb_set(items, '{0,id}', to_jsonb(gen_random_uuid())), '{1,id}', to_jsonb(gen_random_uuid())), '{}');
    failures := failures || 'header totals that do not match the items were accepted'::text;
  exception when data_exception then null; end;

  checks := checks + 1;
  begin
    perform public.create_quotation(proj1, header || '{"total_amount":"99.99"}', '[]', '{}');
    failures := failures || 'inconsistent total accepted'::text;
  exception when check_violation then null; end;

  checks := checks + 1;
  begin
    insert into public.quotations (project_id, currency, total_amount, subtotal) values (proj1, 'EUR', 2, 1);
    failures := failures || 'total without matching subtotal/discount/tax accepted'::text;
  exception when check_violation then null; end;

  checks := checks + 1;
  begin
    perform public.create_quotation(proj1, header || '{"subtotal":"70.69","total_amount":"75.07","discount":"7.07","tax_amount":"11.45"}',
      jsonb_set(jsonb_set(jsonb_set(items, '{0,id}', to_jsonb(gen_random_uuid())), '{1,id}', to_jsonb(gen_random_uuid())), '{0,total_price}', '"59.98"'), '{}');
    failures := failures || 'item total that is not quantity x unit price accepted'::text;
  exception when check_violation then null; end;

  -- Incomplete pricing cannot leave the draft status.
  q3 := public.create_quotation(proj1,
    header || '{"subtotal":"59.97","discount_type":"none","discount_value":"0","discount":"0","tax_rate":null,"tax_amount":"0","total_amount":"59.97","pricing_complete":false}',
    jsonb_build_array(jsonb_set(items -> 0, '{id}', to_jsonb(gen_random_uuid())), jsonb_build_object('id', gen_random_uuid(), 'position', 1, 'description', 'Hinge', 'category', 'hinges', 'quantity', '8', 'unit', 'pcs', 'unit_price', null, 'total_price', null)),
    '{}');
  checks := checks + 1;
  begin
    update public.quotations set status = 'sent' where id = q3;
    failures := failures || 'quotation with missing prices was sent'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    update public.quotations set status = 'accepted' where id = q1;
    failures := failures || 'draft jumped to accepted'::text;
  exception when check_violation then null; end;

  update public.quotations set status = 'sent' where id = q1;
  checks := checks + 1;
  if (select approved_by from public.quotations where id = q1) is distinct from admin_id or (select sent_at from public.quotations where id = q1) is null then
    failures := failures || 'approval/sent stamps missing'::text;
  end if;

  checks := checks + 1;
  begin
    update public.quotations set notes = 'changed after sending' where id = q1;
    failures := failures || 'sent quotation edited in place'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    update public.quotation_items set unit_price = 1, total_price = 3 where quotation_id = q1 and position = 0;
    failures := failures || 'items of a sent quotation edited'::text;
  exception when check_violation then null; end;

  -- Revision: same number, next version, previous preserved and superseded.
  q2 := public.create_quotation(proj1, header || '{"change_summary":{"kind":"revision","reason":"test"}}', jsonb_set(jsonb_set(items, '{0,id}', to_jsonb(gen_random_uuid())), '{1,id}', to_jsonb(gen_random_uuid())), '{}', q1);
  checks := checks + 1;
  if (select quotation_number from public.quotations where id = q2) <> qnum or (select version_number from public.quotations where id = q2) <> 2
     or (select superseded_at from public.quotations where id = q1) is null or (select status from public.quotations where id = q1) <> 'sent'
     or (select unit_price from public.quotation_items where quotation_id = q1 and position = 0) <> 19.99 then
    failures := failures || 'revision did not preserve the previous version'::text;
  end if;
  checks := checks + 1;
  begin
    perform public.create_quotation(proj1, header, '[]', '{}', q1);
    failures := failures || 'superseded version revised again'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    update public.quotations set status = 'accepted' where id = q1;
    failures := failures || 'superseded version accepted'::text;
  exception when check_violation then null; end;

  update public.quotations set status = 'sent' where id = q2;
  update public.quotations set status = 'accepted' where id = q2;
  checks := checks + 1;
  begin
    update public.quotations set status = 'draft' where id = q2;
    failures := failures || 'accepted quotation reopened'::text;
  exception when check_violation then null; end;

  checks := checks + 1;
  select count(*) into n from public.quotation_events where quotation_number = qnum and actor_id = admin_id;
  if n < 5 or not exists (select 1 from public.quotation_events where quotation_id = q2 and event_type = 'revised')
     or not exists (select 1 from public.quotation_events where quotation_id = q2 and event_type = 'status_changed' and to_status = 'accepted') then
    failures := failures || format('quotation history incomplete (%s events)', n);
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.audit_logs where table_name = 'quotations' and record_id = q2 and actor_id = admin_id) then
    failures := failures || 'quotation changes not in audit_logs'::text;
  end if;

  -- ================================================================ employee (designer on proj1): production
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1;
  if (select count(*) from public.quotations) + (select count(*) from public.quotation_items) + (select count(*) from public.quotation_item_costs)
     + (select count(*) from public.quotation_internals) + (select count(*) from public.catalog_prices) + (select count(*) from public.workshop_settings)
     + (select count(*) from public.quotation_events) <> 0 then
    failures := failures || 'employee can read quotations or internal pricing'::text;
  end if;

  checks := checks + 1;
  begin
    insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by) values (proj1, snap_blocked, 'x', emp1_id);
    failures := failures || 'production order from blocked manufacturing data accepted'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by) values (proj2, snap_ok, 'x', emp1_id);
    failures := failures || 'production order for unapproved/foreign project accepted'::text;
  exception when check_violation or insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by, assigned_to) values (proj1, snap_ok, 'x', emp1_id, emp2_id);
    failures := failures || 'order assigned to an employee without project access'::text;
  exception when check_violation then null; end;

  insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by, assigned_to, priority)
    values (proj1, snap_ok, 'client-sent', emp1_id, emp1_id, 'high') returning id into o1;
  checks := checks + 1;
  if (select source_project_version from public.production_orders where id = o1) is distinct from 3
     or (select source_input_hash from public.production_orders where id = o1) <> 'hash-ready-1'
     or (select order_number from public.production_orders where id = o1) !~ '^PO[0-9]{2}-[0-9]{4}$' then
    failures := failures || 'order did not record the snapshot version/hash'::text;
  end if;
  checks := checks + 1;
  begin
    update public.production_orders set manufacturing_snapshot_id = snap_blocked where id = o1;
    failures := failures || 'order snapshot replaced'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    update public.production_orders set status = 'cutting' where id = o1;
    failures := failures || 'stage skipped'::text;
  exception when check_violation then null; end;
  update public.production_orders set status = 'materials_preparation' where id = o1;
  checks := checks + 1;
  if (select actual_start_date from public.production_orders where id = o1) is distinct from current_date
     or (select status_changed_by from public.production_orders where id = o1) is distinct from emp1_id
     or not exists (select 1 from public.production_events where production_order_id = o1 and event_type = 'status_changed' and actor_id = emp1_id and to_value = 'materials_preparation') then
    failures := failures || 'stage change not tracked'::text;
  end if;

  checks := checks + 1;
  begin
    insert into public.production_tasks (production_order_id, stage, title, assigned_to, created_by) values (o1, 'cutting', 'Cut', emp2_id, emp1_id);
    failures := failures || 'task assigned to an employee without project access'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    insert into public.production_tasks (production_order_id, stage, title, planned_start_date, due_date, created_by) values (o1, 'cutting', 'Cut', current_date + 5, current_date + 1, emp1_id);
    failures := failures || 'task due before its start accepted'::text;
  exception when check_violation then null; end;
  insert into public.production_tasks (production_order_id, stage, title, assigned_to, due_date, created_by) values (o1, 'cutting', 'Cut carcasses', emp1_id, current_date + 2, emp1_id) returning id into t1;
  insert into public.production_tasks (production_order_id, stage, title, created_by) values (o1, 'assembly', 'Assemble', emp1_id) returning id into t2;
  update public.production_tasks set status = 'done' where id = t1;
  checks := checks + 1;
  if (select completed_at from public.production_tasks where id = t1) is null
     or not exists (select 1 from public.production_events where task_id = t1 and event_type = 'task_completed')
     or not exists (select 1 from public.production_events where task_id = t1 and event_type = 'task_assigned') then
    failures := failures || 'task completion/assignment not tracked'::text;
  end if;

  foreach txt in array array['cutting', 'edge_banding', 'drilling', 'assembly', 'quality_control', 'ready_for_installation', 'installation'] loop
    update public.production_orders set status = txt where id = o1;
  end loop;
  checks := checks + 1;
  begin
    update public.production_orders set status = 'completed' where id = o1;
    failures := failures || 'order completed with open tasks'::text;
  exception when check_violation then null; end;

  -- Installation scheduling and conflicts (team member booked twice).
  i1 := public.schedule_installation(o1, jsonb_build_object('planned_start', '2030-03-01T08:00:00Z', 'planned_end', '2030-03-01T16:00:00Z',
    'address', 'Rruga 1', 'status', 'planned'), array[emp1_id]);
  insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, created_by) values (proj1, snap_ok, 'x', emp1_id) returning id into o2;
  checks := checks + 1;
  begin
    perform public.schedule_installation(o2, jsonb_build_object('planned_start', '2030-03-01T12:00:00Z', 'planned_end', '2030-03-01T18:00:00Z',
      'address', 'Rruga 2', 'status', 'planned'), array[emp1_id]);
    failures := failures || 'overlapping installation for the same team member accepted'::text;
  exception when exclusion_violation then null; end;
  perform public.schedule_installation(o2, jsonb_build_object('planned_start', '2030-03-02T08:00:00Z', 'planned_end', '2030-03-02T12:00:00Z',
    'address', 'Rruga 2', 'status', 'planned'), array[emp1_id]);
  checks := checks + 1;
  begin
    update public.installations set planned_start = '2030-03-01T10:00:00Z' where production_order_id = o2;
    failures := failures || 'rescheduling into a conflict accepted'::text;
  exception when exclusion_violation then null; end;
  checks := checks + 1;
  if not exists (select 1 from public.production_events where production_order_id = o1 and event_type = 'installation_scheduled')
     or not exists (select 1 from public.production_events where production_order_id = o1 and event_type = 'installation_team_changed') then
    failures := failures || 'installation scheduling not tracked'::text;
  end if;

  -- ================================================================ employee without access, then as assignee only
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', emp2_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if (select count(*) from public.production_orders) + (select count(*) from public.production_tasks) + (select count(*) from public.production_events)
     + (select count(*) from public.installations) <> 0 then
    failures := failures || 'employee without access sees production data'::text;
  end if;
  update public.production_orders set priority = 'low' where id = o1;
  execute 'reset role';
  checks := checks + 1;
  if (select priority from public.production_orders where id = o1) <> 'high' then
    failures := failures || 'employee without access updated an order'::text;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  insert into public.project_members (project_id, user_id, member_role) values (proj1, emp2_id, 'viewer');
  update public.production_orders set assigned_to = emp2_id where id = o2;
  perform set_config('request.jwt.claims', json_build_object('sub', emp2_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.production_orders set status = 'materials_preparation' where id = o2;
  checks := checks + 1;
  if (select status from public.production_orders where id = o2) <> 'materials_preparation' then
    failures := failures || 'assigned employee could not move the stage'::text;
  end if;
  checks := checks + 1;
  begin
    update public.production_orders set priority = 'urgent' where id = o2;
    failures := failures || 'assigned viewer changed the priority'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    insert into public.production_tasks (production_order_id, stage, title, created_by) values (o2, 'cutting', 'x', emp2_id);
    failures := failures || 'viewer created a task'::text;
  exception when insufficient_privilege then null; end;

  -- ================================================================ client
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if (select count(*) from public.quotations) <> 0 then
    failures := failures || 'client sees quotations that were not shared'::text;
  end if;

  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    update public.quotations set shared_with_client = true where id = q3;
    failures := failures || 'draft shared with the client'::text;
  exception when check_violation then null; end;
  update public.quotations set shared_with_client = true where id = q2;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if (select count(*) from public.quotations) <> 1 or (select count(*) from public.quotation_items) <> 2 then
    failures := failures || 'client does not see the shared quotation and its items'::text;
  end if;
  checks := checks + 1;
  if (select count(*) from public.quotation_item_costs) + (select count(*) from public.quotation_internals) + (select count(*) from public.catalog_prices)
     + (select count(*) from public.workshop_settings) + (select count(*) from public.quotation_events) + (select count(*) from public.production_orders)
     + (select count(*) from public.production_tasks) + (select count(*) from public.installations) <> 0 then
    failures := failures || 'client sees internal costs or production data'::text;
  end if;
  update public.quotations set status = 'rejected' where id = q2;
  update public.production_tasks set status = 'cancelled' where id = t2;
  execute 'reset role';
  checks := checks + 1;
  if (select status from public.quotations where id = q2) <> 'accepted' or (select status from public.production_tasks where id = t2) <> 'todo' then
    failures := failures || 'client modified a quotation or production record'::text;
  end if;

  -- ---------------------------------------------------------------- anonymous
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  checks := checks + 1;
  begin
    select count(*) into n from public.quotations;
    failures := failures || 'anon can query quotations'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ---------------------------------------------------------------- report (always rolls back)
  if cardinality(failures) = 0 then
    raise exception 'QUOTATION/PRODUCTION TEST PASSED (% checks)', checks;
  else
    raise exception 'QUOTATION/PRODUCTION TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
  end if;
end;
$$;
