-- Price lists (admin write, staff read, client nothing), activation, and project renders.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/supplier_prices_renders_test.sql`,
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
  list_a   uuid;
  list_b   uuid;
  n        int;
  who      text;
  denied   boolean;
  checks   int := 0;
  failures text[] := '{}';
  items    jsonb := '[{"code":"DR-160","name":"Doreze 160 mm","category":"doreza","unit":"pcs","price":2.50,"attrs":{"lengthMm":160}},
                      {"code":"MN-1","name":"Menteshe","category":"mentesha","unit":"pcs","price":null}]';
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pl-admin@test.invalid', '{}', now(), now(), now()),
    (emp_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pl-emp@test.invalid',   '{}', now(), now(), now()),
    (cli_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pl-cli@test.invalid',   '{}', now(), now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, emp_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp_id, 'employee'), (cli_id, 'client')) x(u, k)
  join public.roles r on r.key = x.k;
  insert into public.customers (organization_id, first_name, last_name, name) values (org_id, 'Test', 'Render', 'Test Render') returning id into cust_id;
  insert into public.projects (customer_id, name) values (cust_id, 'Render test') returning id into proj_id;

  -- admin: import twice, activate one then the other
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  list_a := public.import_price_list('ProLine', 'A', items);
  list_b := public.import_price_list('ProLine', 'B', items);
  perform public.activate_price_list(list_a);
  perform public.activate_price_list(list_b);
  checks := checks + 1;
  select count(*) into n from public.supplier_price_lists where active and id in (list_a, list_b);
  if n <> 1 or not (select active from public.supplier_price_lists where id = list_b) then
    failures := failures || format('expected only list B active, got %s active', n);
  end if;
  execute 'reset role';

  -- employee reads but cannot write; client sees nothing
  foreach who in array array['employee', 'client'] loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', case who when 'employee' then emp_id else cli_id end, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    checks := checks + 1;
    select count(*) into n from public.supplier_price_items where list_id = list_b;
    if n <> (case who when 'employee' then 2 else 0 end) then failures := failures || format('%s sees %s items', who, n); end if;
    checks := checks + 1;
    denied := false;
    begin
      perform public.import_price_list('X', 'X', items);
    exception when insufficient_privilege then denied := true;
    end;
    if not denied then failures := failures || format('%s imported a list', who); end if;
    checks := checks + 1;
    denied := false;
    begin
      perform public.activate_price_list(list_a);
    exception when insufficient_privilege then denied := true;
    end;
    if not denied then failures := failures || format('%s activated a list', who); end if;
    checks := checks + 1;
    update public.supplier_price_items set price = 0 where list_id = list_b;
    get diagnostics n = row_count;
    if n <> 0 then failures := failures || format('%s updated %s prices', who, n); end if;
    execute 'reset role';
  end loop;

  -- renders: admin saves, outsiders see nothing and cannot insert, the path must match the project
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.project_renders (project_id, path, label) values (proj_id, proj_id || '/a.webp', 'Nga kendi');
  checks := checks + 1;
  denied := false;
  begin
    insert into public.project_renders (project_id, path, label) values (proj_id, gen_random_uuid() || '/b.webp', 'x');
  exception when check_violation then denied := true;
  end;
  if not denied then failures := failures || 'render path outside the project accepted'::text; end if;
  execute 'reset role';

  -- a client with a share sees a render only once it is shared
  insert into public.client_shares (project_id, client_id) values (proj_id, cli_id);
  foreach n in array array[0, 1] loop
    checks := checks + 1;
    update public.project_renders set client_visible = (n = 1) where project_id = proj_id;
    perform set_config('request.jwt.claims', json_build_object('sub', cli_id, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    if (select count(*) from public.project_renders where project_id = proj_id) <> n then
      failures := failures || format('shared client should see %s renders', n);
    end if;
    execute 'reset role';
  end loop;
  delete from public.client_shares where project_id = proj_id;

  foreach who in array array['employee', 'client'] loop
    perform set_config('request.jwt.claims',
      json_build_object('sub', case who when 'employee' then emp_id else cli_id end, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    checks := checks + 1;
    select count(*) into n from public.project_renders where project_id = proj_id;
    if n <> 0 then failures := failures || format('%s (not a member) sees %s renders', who, n); end if;
    checks := checks + 1;
    denied := false;
    begin
      insert into public.project_renders (project_id, path, label) values (proj_id, proj_id || '/' || who || '.webp', 'x');
    exception when insufficient_privilege then denied := true;
    end;
    if not denied then failures := failures || format('%s (not a member) inserted a render', who); end if;
    execute 'reset role';
  end loop;

  raise exception 'supplier_prices_renders_test: % checks, % failures: %', checks, coalesce(array_length(failures, 1), 0), failures;
end;
$$;
