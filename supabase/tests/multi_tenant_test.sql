-- Two firms side by side: every table is checked for rows of the other firm (read, change, delete, insert), plus the
-- functions that bypass RLS, clients shared by both firms, and an account that is staff in one firm and client in the other.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/multi_tenant_test.sql`,
-- the SQL editor or MCP execute_sql). It creates throwaway users and data, then ALWAYS raises an exception so the
-- transaction rolls back and nothing is left behind. The final error message is the report.

do $$
declare
  org_a uuid; org_b uuid;
  admin_a uuid := gen_random_uuid(); emp_a uuid := gen_random_uuid(); cli_a uuid := gen_random_uuid();
  admin_b uuid := gen_random_uuid(); emp_b uuid := gen_random_uuid(); cli_b uuid := gen_random_uuid();
  both_cli uuid := gen_random_uuid(); nobody uuid := gen_random_uuid();
  firm record; t record; who record; rec record;
  cust uuid; proj uuid; room uuid; wall uuid; snap uuid; ver uuid; rev uuid; quote uuid; draft uuid; item uuid;
  ord uuid; task uuid; inst uuid; list uuid; cr uuid;
  proj_a uuid; proj_b uuid; cust_a uuid; cust_b uuid; quote_a uuid; quote_b uuid; draft_a uuid; rev_a uuid; ord_a uuid; room_a uuid; list_a uuid; list_b uuid;
  h text := repeat('a', 32);
  seen_a tid[]; seen_b tid[]; row_json jsonb; pk text; n bigint; txt text; data jsonb;
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner): the same data in both firms
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', e || '@test.invalid', '{}', now(), now(), now()
  from (values (admin_a, 'mt-admin-a'), (emp_a, 'mt-emp-a'), (cli_a, 'mt-cli-a'), (admin_b, 'mt-admin-b'), (emp_b, 'mt-emp-b'),
               (cli_b, 'mt-cli-b'), (both_cli, 'mt-both'), (nobody, 'mt-nobody')) x(u, e);

  insert into public.organizations (name) values ('Firm A') returning id into org_a;
  insert into public.organizations (name) values ('Firm B') returning id into org_b;

  checks := checks + 1;
  begin
    insert into public.user_roles (user_id, role_id) select admin_a, r.id from public.roles r where r.key = 'admin';
    failures := failures || 'staff role accepted without a firm'::text;
  exception when check_violation then null; end;

  update public.profiles set organization_id = org_a where id in (admin_a, emp_a);
  update public.profiles set organization_id = org_b where id in (admin_b, emp_b);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_a, 'admin'), (emp_a, 'employee'), (cli_a, 'client'), (admin_b, 'admin'), (emp_b, 'employee'),
                              (cli_b, 'client'), (both_cli, 'client')) x(u, k)
  join public.roles r on r.key = x.k;

  for firm in select * from (values (org_a, admin_a, emp_a, cli_a, 'A'), (org_b, admin_b, emp_b, cli_b, 'B')) f(org, adm, emp, cli, tag) loop
    -- Written as the firm's admin (claims only, RLS off) so defaults such as organization_id and created_by apply.
    perform set_config('request.jwt.claims', json_build_object('sub', firm.adm, 'role', 'authenticated')::text, true);
    -- Same email, catalog ids and active price list in both firms: uniqueness is per firm.
    insert into public.customers (first_name, last_name, name, email) values ('Same', 'Customer', 'x', 'same@test.invalid') returning id into cust;
    insert into public.projects (customer_id, name) values (cust, 'Kitchen ' || firm.tag) returning id into proj;
    insert into public.project_members (project_id, user_id, member_role) values (proj, firm.emp, 'designer');
    insert into public.project_internals (project_id, internal_notes) values (proj, 'secret ' || firm.tag);
    insert into public.project_financials (project_id, actual_price) values (proj, 1000);
    insert into public.project_payments (project_id, kind, percent) values (proj, 'deposit', 50);
    insert into public.project_invitations (project_id, email, token_hash, expires_at)
      values (proj, 'invite@test.invalid', encode(sha256(convert_to(firm.tag, 'UTF8')), 'hex'), now() + interval '3 days');
    insert into public.client_shares (project_id, client_id) values (proj, firm.cli), (proj, both_cli);
    insert into public.project_appointments (project_id, kind, starts_at, ends_at) values (proj, 'meeting', now() + interval '1 day', now() + interval '25 hours');
    insert into public.preproduction_checks (project_id, item, done_at, note) values (proj, 'override', now(), 'test');
    insert into public.rooms (project_id, name, ceiling_height_mm) values (proj, 'Room', 2600) returning id into room;
    insert into public.walls (room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm) values (room, 0, 0, 0, 4000, 0) returning id into wall;
    insert into public.room_openings (wall_id, opening_type, offset_mm, width_mm, height_mm) values (wall, 'door', 100, 800, 2000);
    insert into public.room_obstacles (room_id, obstacle_type, x_mm, y_mm, width_mm, depth_mm, height_mm) values (room, 'pipe', 1, 1, 50, 50, 50);
    insert into public.room_objects (project_id, room_id, catalog_id, name, position_x_mm, position_y_mm) values (proj, room, 'oven', 'Oven', 1, 1);
    insert into public.furniture_items (project_id, category, cabinet_type, name, width_mm, height_mm, depth_mm, config, engine_version)
      values (proj, 'base', 'base_door', 'Cabinet', 600, 720, 560, '{}', 1);
    insert into public.countertops (project_id, room_id, name, position_x_mm, position_y_mm, elevation_mm, length_mm, depth_mm, thickness_mm)
      values (proj, room, 'Top', 0, 0, 720, 600, 600, 38);
    insert into public.project_renders (project_id, path, label) values (proj, proj || '/r.jpg', 'Render');
    insert into storage.objects (bucket_id, name, metadata) values ('project-renders', proj || '/r.jpg', '{"size": 700}');
    insert into public.project_versions (project_id, version_number, label) values (proj, 50, 'Review') returning id into ver;
    insert into public.design_reviews (project_id, review_number, project_version_id, design_snapshot, design_hash)
      values (proj, 1, ver, '{}', h) returning id into rev;
    insert into public.design_approvals (design_review_id, project_id, project_version_id, decision, design_hash, client_id)
      values (rev, proj, ver, 'approved', h, firm.cli);
    insert into public.walkin_films (project_id, design_version_id, film_path, poster_path, stops)
      values (proj, rev, proj || '/' || rev || '/film.mp4', proj || '/' || rev || '/poster.webp', '{}');
    insert into public.change_requests (project_id, category, title, description, created_by) values (proj, 'other', 'Change', 'Please', firm.cli) returning id into cr;

    insert into public.kitchen_components (name, items) values ('Component ' || firm.tag, '[{}]');
    insert into public.materials (id, name, category) values ('mt:board', 'Board ' || firm.tag, 'melamine');
    insert into public.hardware_items (id, name, category) values ('mt:hinge', 'Hinge ' || firm.tag, 'hinge');
    insert into public.catalog_prices (material_id, unit, unit_cost, currency) values ('mt:board', 'sheet', 10, 'EUR');
    insert into public.catalog_prices (hardware_id, unit, unit_cost, currency) values ('mt:hinge', 'pcs', 1, 'EUR');
    insert into public.supplier_price_lists (supplier, name, active) values ('S', 'List ' || firm.tag, true) returning id into list;
    insert into public.supplier_price_items (list_id, code, name, category, unit, price) values (list, 'c1', 'Item', 'tjeter', 'pcs', 5);
    update public.workshop_settings set default_margin_pct = 33, hardware_rules = jsonb_build_object('firm', firm.tag) where organization_id = firm.org;

    insert into public.manufacturing_snapshots (project_id, input_hash, calculation_version, engine_version, status, settings, result)
      values (proj, 'hash-ready-1', 1, 1, 'ready', '{}', '{}') returning id into snap;
    insert into public.quotations (project_id, customer_id, currency, subtotal, total_amount, pricing_complete, valid_until)
      values (proj, cust, 'EUR', 100, 100, true, current_date + 30) returning id into quote;
    insert into public.quotation_items (quotation_id, description, category, quantity, unit, unit_price, total_price)
      values (quote, 'Work', 'labor', 1, 'pcs', 100, 100) returning id into item;
    insert into public.quotation_item_costs (item_id, quotation_id, unit_cost, cost_total) values (item, quote, 60, 60);
    insert into public.quotation_internals (quotation_id, internal_notes) values (quote, 'margin');
    update public.quotations set status = 'sent' where id = quote;
    update public.quotations set shared_with_client = true where id = quote;
    insert into public.quotation_client_responses (quotation_id, project_id, client_id, response, comment) values (quote, proj, firm.cli, 'comment', 'Hi');
    insert into public.quotations (project_id, customer_id, currency) values (proj, cust, 'EUR') returning id into draft;

    update public.projects set status = 'designing' where id = proj;
    update public.projects set status = 'waiting_for_client_approval' where id = proj;
    update public.projects set status = 'approved' where id = proj;
    -- The design hash of the review is made up, so production is prepared before that review counts.
    update public.design_reviews set status = 'superseded' where id = rev;
    insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash, assigned_to) values (proj, snap, 'x', firm.emp) returning id into ord;
    update public.design_reviews set status = 'approved' where id = rev;
    insert into public.production_tasks (production_order_id, stage, title, assigned_to) values (ord, 'cutting', 'Cut', firm.emp) returning id into task;
    insert into public.installations (production_order_id, planned_start, planned_end, address) values (ord, now(), now() + interval '2 hours', 'Street') returning id into inst;
    insert into public.installation_team (installation_id, user_id) values (inst, firm.emp);

    if firm.tag = 'A' then
      proj_a := proj; cust_a := cust; quote_a := quote; draft_a := draft; rev_a := rev; ord_a := ord; room_a := room; list_a := list;
    else
      proj_b := proj; cust_b := cust; quote_b := quote; list_b := list;
    end if;
  end loop;

  checks := checks + 1;
  if (select count(distinct organization_id) from public.projects where id in (proj_a, proj_b)) <> 2
     or (select organization_id from public.projects where id = proj_a) <> org_a then
    failures := failures || 'projects are not in the firm of their customer'::text;
  end if;

  -- ---------------------------------------------------------------- numbers and starting materials per firm
  txt := to_char(now(), 'YY');
  checks := checks + 1;
  if (select array_agg(code) from public.projects where id in (proj_a, proj_b)) <> array['P' || txt || '-0001', 'P' || txt || '-0001']
     or (select array_agg(quotation_number order by quotation_number) from public.quotations where project_id = proj_a) <> array['Q' || txt || '-0001', 'Q' || txt || '-0002']
     or (select array_agg(quotation_number order by quotation_number) from public.quotations where project_id = proj_b) <> array['Q' || txt || '-0001', 'Q' || txt || '-0002']
     or (select array_agg(order_number) from public.production_orders where project_id in (proj_a, proj_b)) <> array['PO' || txt || '-0001', 'PO' || txt || '-0001'] then
    failures := failures || 'the numbers of a new firm do not start at 0001'::text;
  end if;
  checks := checks + 1;
  if (select count(*) from private.starter_materials) = 0
     or exists (select 1 from (values (org_a), (org_b)) o(id) cross join private.starter_materials s
                left join public.materials m on m.organization_id = o.id and m.id = s.id
                where m.id is null or not m.is_active or (m.name, m.category, m.thickness_mm, m.texture_url, m.sheet_length_mm, m.sheet_width_mm, m.color) is distinct from
                  (s.name, s.category, s.thickness_mm, s.texture_url, s.sheet_length_mm, s.sheet_width_mm, s.color))
     or exists (select 1 from public.catalog_prices where organization_id in (org_a, org_b) and material_id <> 'mt:board') then
    failures := failures || 'a new firm does not get exactly the starting materials'::text;
  end if;
  checks := checks + 1;
  if has_function_privilege('authenticated', 'private.next_number(uuid, text)', 'execute')
     or has_table_privilege('authenticated', 'private.number_counters', 'select, insert, update, delete')
     or has_table_privilege('authenticated', 'private.starter_materials', 'select, insert, update, delete') then
    failures := failures || 'users can reach the counters or the starting materials'::text;
  end if;
  begin
    data := '{}';
    -- As owner (no RLS): firm A has two versions of Q-0001, the next version of firm B is still number 2.
    insert into public.quotations (project_id, customer_id, currency, previous_version_id) values (proj_a, cust_a, 'EUR', quote_a);
    insert into public.quotations (project_id, customer_id, currency, previous_version_id) values (proj_b, cust_b, 'EUR', quote_b)
      returning jsonb_build_object('revised', quotation_number || ' v' || version_number) into data;
    -- Typed-in quotation numbers are ignored; a typed-in project code is kept and skipped by the counter.
    insert into public.quotations (project_id, customer_id, currency, quotation_number) values (proj_b, cust_b, 'EUR', 'Q00-9999')
      returning data || jsonb_build_object('typed', quotation_number) into data;
    insert into public.projects (customer_id, name, code) values (cust_b, 'Typed', 'P' || txt || '-0002');
    insert into public.projects (customer_id, name) values (cust_b, 'Next') returning data || jsonb_build_object('skipped', code) into data;
    begin
      insert into public.projects (customer_id, name, code) values (cust_b, 'Twice', 'P' || txt || '-0001');
      data := data || '{"twice": true}';
    exception when unique_violation then null; end;
    -- Longer than four digits: nothing is cut off.
    update private.number_counters set last_value = 9999 where organization_id = org_b and prefix = 'P';
    insert into public.projects (customer_id, name) values (cust_b, 'Many') returning data || jsonb_build_object('many', code) into data;
    raise exception using errcode = 'MT001', message = data::text;
  exception when sqlstate 'MT001' then
    checks := checks + 1;
    if sqlerrm::jsonb <> jsonb_build_object('revised', 'Q' || txt || '-0001 v2', 'typed', 'Q' || txt || '-0003', 'skipped', 'P' || txt || '-0003',
                                            'many', 'P' || txt || '-10000') then
      failures := failures || format('wrong numbers: %s', sqlerrm);
    end if;
  end;

  -- ---------------------------------------------------------------- every table: what A sees, B must not see or touch
  for t in select c.oid, c.relname from pg_catalog.pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname <> 'roles' order by c.relname loop
    checks := checks + 1;
    if not (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = t.oid) then
      failures := failures || format('%s has no RLS', t.relname);
    end if;

    perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    -- The client both firms work with is the only account both may see.
    execute format('select coalesce(array_agg(x.ctid), ''{}'') from public.%I x where %s', t.relname,
      case t.relname when 'profiles' then format('x.id <> %L', both_cli) when 'user_roles' then format('x.user_id <> %L', both_cli) else 'true' end) into seen_a;
    execute 'reset role';
    checks := checks + 1;
    if cardinality(seen_a) = 0 then
      -- Notifications are personal; the sweep must not pass because a table is empty.
      if t.relname <> 'notifications' then failures := failures || format('%s: admin A sees nothing, table not covered', t.relname); end if;
      continue;
    end if;

    for who in select * from (values (admin_b, 'admin B'), (emp_b, 'employee B'), (cli_b, 'client B'), (nobody, 'account without role')) w(id, name) loop
      perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      checks := checks + 1;
      execute format('select coalesce(array_agg(x.ctid), ''{}'') from public.%I x', t.relname) into seen_b;
      if seen_a && seen_b then failures := failures || format('%s reads %s of firm A', who.name, t.relname); end if;
      execute 'reset role';
    end loop;

    select a.attname into pk from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    where i.indrelid = t.oid and i.indisprimary;
    execute format('select to_jsonb(x) from public.%I x where x.ctid = $1', t.relname) into row_json using seen_a[1];

    perform set_config('request.jwt.claims', json_build_object('sub', admin_b, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    checks := checks + 1;
    begin
      execute format('update public.%I x set %I = x.%I where x.ctid = any ($1)', t.relname, pk, pk) using seen_a;
      get diagnostics n = row_count;
      if n > 0 then failures := failures || format('admin B updates %s %s of firm A', n, t.relname); end if;
    exception when insufficient_privilege then null; end;
    checks := checks + 1;
    begin
      execute format('delete from public.%I x where x.ctid = any ($1)', t.relname) using seen_a;
      get diagnostics n = row_count;
      if n > 0 then failures := failures || format('admin B deletes %s %s of firm A', n, t.relname); end if;
    exception when insufficient_privilege then null; end;
    checks := checks + 1;
    begin
      -- A copy of A's row under a new id: only the firm can be the reason to refuse it.
      if row_json ? 'id' then row_json := row_json || jsonb_build_object('id', case when t.relname in ('materials', 'hardware_items') then 'mt:copy' else gen_random_uuid()::text end); end if;
      if row_json ? 'created_by' then row_json := row_json || jsonb_build_object('created_by', admin_b); end if;
      execute format('insert into public.%I select * from jsonb_populate_record(null::public.%I, $1)', t.relname, t.relname) using row_json;
      failures := failures || format('admin B inserts %s into firm A', t.relname);
    exception
      when insufficient_privilege then null;
      when others then
        -- Refused by a trigger before RLS is asked (hidden parent, or a quotation that is no longer a draft).
        if not (t.relname in ('quotations', 'quotation_items', 'quotation_item_costs', 'installation_team', 'production_orders', 'change_requests')) then
          failures := failures || format('insert into %s refused by something else: %s %s', t.relname, sqlstate, sqlerrm);
        end if;
    end;
    execute 'reset role';
  end loop;

  -- ---------------------------------------------------------------- admin B: targeted attempts
  perform set_config('request.jwt.claims', json_build_object('sub', admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1;
  begin
    perform public.create_project(cust_a, 'Stolen customer');
    failures := failures || 'project created for a customer of firm A'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    update public.projects set customer_id = cust_a where id = proj_b;
    failures := failures || 'project given to a customer of firm A'::text;
  exception when insufficient_privilege or check_violation then null; end;
  checks := checks + 1;
  begin
    update public.projects set customer_id = cust_a, organization_id = org_a where id = proj_b;
    failures := failures || 'project pushed into firm A'::text;
  exception when insufficient_privilege or check_violation then null; end;
  checks := checks + 1;
  begin
    insert into public.customers (organization_id, first_name, last_name, name) values (org_a, 'X', 'Y', 'x');
    failures := failures || 'customer created in firm A'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    update public.profiles set organization_id = org_a where id = admin_b;
    failures := failures || 'admin B moved into firm A'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    insert into public.user_roles (user_id, role_id) select nobody, r.id from public.roles r where r.key = 'client';
    failures := failures || 'admin B gave a role to an account outside the firm'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    insert into public.project_members (project_id, user_id) values (proj_b, emp_a);
    failures := failures || 'staff of firm A added to a project of firm B'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    update public.projects set assigned_to = emp_a where id = proj_b;
    failures := failures || 'project of firm B assigned to staff of firm A'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    insert into public.quotation_items (quotation_id, description, category, quantity, unit) values (draft_a, 'X', 'labor', 1, 'pcs');
    failures := failures || 'item added to a draft quotation of firm A'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    perform public.activate_price_list(list_a);
    failures := failures || 'price list of firm A activated by admin B'::text;
  exception when no_data_found then null; end;
  checks := checks + 1;
  begin
    perform public.publish_design_review(proj_a);
    failures := failures || 'design of firm A published by admin B'::text;
  exception when insufficient_privilege or no_data_found then null; end;
  checks := checks + 1;
  begin
    perform public.decide_design_review(rev_a, 'approved', null, cli_a);
    failures := failures || 'design of firm A approved by admin B'::text;
  exception when insufficient_privilege or no_data_found then null; end;
  checks := checks + 1;
  begin
    perform public.restore_approved_design(rev_a);
    failures := failures || 'design of firm A restored by admin B'::text;
  exception when insufficient_privilege or no_data_found then null; end;
  checks := checks + 1;
  begin
    perform public.request_from_client(proj_a, 'measured', 'Please');
    failures := failures || 'client of firm A asked by admin B'::text;
  exception when insufficient_privilege or no_data_found then null; end;
  checks := checks + 1;
  begin
    perform public.create_room(proj_a, 'Room', 'kitchen', 2600);
    failures := failures || 'room created in a project of firm A'::text;
  exception when insufficient_privilege then null; end;

  checks := checks + 1;
  if (select count(*) from public.project_timeline(proj_a)) + (select count(*) from public.portal_appointments(proj_a))
     + (select count(*) from public.portal_project_payments(proj_a)) + (select count(*) from public.project_design_state(proj_a)) <> 0
     or public.project_design_current(proj_a) is not null or public.quotation_document_header(quote_a) is not null
     or public.project_deposit_paid_on(proj_a) is not null or public.portal_walkin_film(proj_a) is not null then
    failures := failures || 'a function returns data of firm A to admin B'::text;
  end if;

  checks := checks + 1;
  begin
    insert into public.project_appointments (project_id, kind, starts_at, ends_at, assignee) values (proj_b, 'meeting', now(), now() + interval '1 hour', admin_a);
    failures := failures || 'appointment of firm B assigned to (and notifying) staff of firm A'::text;
  exception when check_violation then null; end;

  -- Without a filter only the update/delete policies decide, not what the user can see.
  checks := checks + 1;
  begin
    update public.profiles set phone = '000000';
    update public.project_versions set notes = 'blind';
    update public.client_shares set permission = 'comment';
    delete from public.user_roles;
    execute 'reset role';
    select string_agg(x.what, ', ') into txt from (
      select 'profiles' what where exists (select 1 from public.profiles where phone = '000000' and id not in (admin_b, emp_b))
      union all select 'project_versions' where exists (select 1 from public.project_versions where notes = 'blind' and project_id <> proj_b)
      union all select 'client_shares' where exists (select 1 from public.client_shares where permission = 'comment' and project_id <> proj_b)
      union all select 'user_roles' where (select count(*) from public.user_roles where user_id in (admin_a, emp_a, cli_a, cli_b, both_cli, admin_b)) <> 6
    ) x;
    raise exception using errcode = 'MT001', message = coalesce(txt, '');
  exception when sqlstate 'MT001' then
    if sqlerrm <> '' then failures := failures || format('changes without a filter reach other firms: %s', sqlerrm); end if;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- What admin B may do.
  checks := checks + 1;
  if public.workshop_hardware_rules() ->> 'firm' is distinct from 'B' or (select count(*) from public.workshop_settings) <> 1 then
    failures := failures || 'admin B does not get the settings of firm B'::text;
  end if;
  checks := checks + 1;
  if (select storage_bytes from public.admin_space_usage()) <> 700 or (select count(*) from storage.objects) <> 1 then
    failures := failures || 'files are not limited to firm B'::text;
  end if;
  checks := checks + 1;
  if (select name from public.organizations) is distinct from 'Firm B' or (select count(*) from public.projects) <> 1
     or (select count(*) from public.project_timeline(proj_b)) = 0 then
    failures := failures || 'admin B does not see exactly firm B'::text;
  end if;
  checks := checks + 1;
  if (select count(*) from public.profiles where id in (admin_b, emp_b, cli_b, both_cli)) <> 4 then
    failures := failures || 'admin B does not see the own staff and clients'::text;
  end if;
  checks := checks + 1;
  proj := public.start_project(null, 'New', 'Customer', '044000000', 'New kitchen', 'kitchen', null, now() + interval '2 days');
  if (select organization_id from public.projects where id = proj) is distinct from org_b
     or (select c.organization_id from public.customers c join public.projects p on p.customer_id = c.id where p.id = proj) is distinct from org_b then
    failures := failures || 'start_project did not stay in firm B'::text;
  end if;
  checks := checks + 1;
  list := public.import_price_list('S', 'Second', '[{"code":"x","name":"X","category":"tjeter","unit":"pcs","price":1}]');
  perform public.activate_price_list(list);
  update public.workshop_settings set default_margin_pct = 44 where singleton;
  execute 'reset role';
  if not (select active from public.supplier_price_lists where id = list_a) or (select active from public.supplier_price_lists where id = list_b)
     or (select default_margin_pct from public.workshop_settings where organization_id = org_a) <> 33 then
    failures := failures || 'prices or settings of firm A changed by admin B'::text;
  end if;
  checks := checks + 1;
  if exists (select 1 from public.audit_logs l where l.actor_id = admin_b and l.organization_id is distinct from org_b) then
    failures := failures || 'changes by admin B are not logged in firm B'::text;
  end if;

  -- ---------------------------------------------------------------- a client of both firms
  perform set_config('request.jwt.claims', json_build_object('sub', both_cli, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if (select count(*) from public.projects) <> 2 or (select count(*) from public.quotations) <> 2 then
    failures := failures || 'a client of both firms does not see both projects'::text;
  end if;
  checks := checks + 1;
  if public.quotation_document_header(quote_a) -> 'company' ->> 'name' is distinct from 'Firm A'
     or public.quotation_document_header(quote_b) -> 'company' ->> 'name' is distinct from 'Firm B' then
    failures := failures || 'quotation shows the wrong company'::text;
  end if;
  checks := checks + 1;
  if (select count(*) from public.customers) + (select count(*) from public.workshop_settings) + (select count(*) from public.materials)
     + (select count(*) from public.organizations) + (select count(*) from public.project_payments) <> 0 then
    failures := failures || 'a client reads internal data'::text;
  end if;
  perform public.respond_to_quotation(quote_a, 'comment', 'Only for firm A');
  execute 'reset role';
  checks := checks + 1;
  if not exists (select 1 from public.notifications where user_id = admin_a and body = 'Only for firm A')
     or exists (select 1 from public.notifications where user_id in (admin_b, emp_b) and project_id = proj_a) then
    failures := failures || 'notifications reach the wrong firm'::text;
  end if;

  -- ---------------------------------------------------------------- admin of firm B who is also a client of firm A
  insert into public.user_roles (user_id, role_id) select admin_b, r.id from public.roles r where r.key = 'client';
  insert into public.client_shares (project_id, client_id) values (proj_a, admin_b);
  perform set_config('request.jwt.claims', json_build_object('sub', admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if not exists (select 1 from public.projects where id = proj_a) or not exists (select 1 from public.quotations where id = quote_a) then
    failures := failures || 'staff who is a client elsewhere does not see the shared project'::text;
  end if;
  checks := checks + 1;
  if exists (select 1 from public.quotations where id = draft_a)
     or exists (select 1 from public.quotation_events where quotation_id in (quote_a, draft_a))
     or exists (select 1 from public.quotation_internals where quotation_id = quote_a)
     or exists (select 1 from public.project_internals where project_id = proj_a)
     or exists (select 1 from public.project_financials where project_id = proj_a)
     or exists (select 1 from public.project_payments where project_id = proj_a)
     or exists (select 1 from public.project_invitations where project_id = proj_a)
     or exists (select 1 from public.project_members where project_id = proj_a)
     or exists (select 1 from public.client_shares where project_id = proj_a and client_id <> admin_b)
     or exists (select 1 from public.rooms where project_id = proj_a)
     or exists (select 1 from public.production_orders where project_id = proj_a)
     or exists (select 1 from public.customers where id = cust_a)
     or exists (select 1 from public.audit_logs where project_id = proj_a) then
    failures := failures || 'a shared project opens internal data of firm A'::text;
  end if;
  checks := checks + 1;
  update public.projects set name = 'Hacked' where id = proj_a;
  get diagnostics n = row_count;
  if n > 0 then failures := failures || 'a client of firm A changes the project'::text; end if;
  checks := checks + 1;
  begin
    insert into public.client_shares (project_id, client_id) values (proj_a, cli_b);
    failures := failures || 'a client of firm A shares the project'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- Firm A sees this account as a client, never as staff.
  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if (select string_agg(r.key, ',') from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = admin_b) is distinct from 'client' then
    failures := failures || 'firm A sees the staff role of a client in firm B'::text;
  end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- a new client accepts an invitation of firm A
  insert into public.project_invitations (project_id, email, token_hash, expires_at, created_by)
    values (proj_a, 'mt-nobody@test.invalid', encode(sha256(convert_to('mt-token-0123456789-abcdef', 'UTF8')), 'hex'), now() + interval '1 day', admin_a);
  perform set_config('request.jwt.claims', json_build_object('sub', nobody, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.accept_project_invitation('mt-token-0123456789-abcdef');
  checks := checks + 1;
  if (select array_agg(id) from public.projects) is distinct from array[proj_a] then
    failures := failures || 'an invited client does not see exactly the shared project'::text;
  end if;
  execute 'reset role';
  checks := checks + 1;
  if (select l.organization_id from public.audit_logs l where l.table_name = 'user_roles' and l.actor_id = nobody) is distinct from org_a then
    failures := failures || 'the accepted invitation is not logged in firm A'::text;
  end if;

  if cardinality(failures) = 0 then
    raise exception 'MULTI TENANT TEST PASSED (% checks)', checks;
  end if;
  raise exception 'MULTI TENANT TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
end $$;
