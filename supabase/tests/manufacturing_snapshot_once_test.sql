-- store_manufacturing_snapshot: the same input is stored once, a changed input is a new row, and only staff who may edit
-- the project can store.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/manufacturing_snapshot_once_test.sql`,
-- the SQL editor or MCP execute_sql). It ALWAYS raises an exception at the end so the transaction rolls back; the final
-- error message is the report.

do $$
declare
  org_a uuid; org_b uuid; cust uuid; proj uuid;
  admin_a uuid := gen_random_uuid();
  admin_b uuid := gen_random_uuid();
  cli     uuid := gen_random_uuid();
  first_id uuid; again uuid; changed uuid; back uuid;
  snap jsonb;
  who record;
  n int;
  checks int := 0;
  failures text[] := '{}';
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', e, '{}', now(), now(), now()
  from (values (admin_a, 'ms-admin@test.invalid'), (admin_b, 'ms-admin-b@test.invalid'), (cli, 'ms-cli@test.invalid')) x(u, e);
  insert into public.organizations (name) values ('Snapshots A') returning id into org_a;
  insert into public.organizations (name) values ('Snapshots B') returning id into org_b;
  update public.profiles set organization_id = org_a where id = admin_a;
  update public.profiles set organization_id = org_b where id = admin_b;
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_a, 'admin'), (admin_b, 'admin'), (cli, 'client')) x(u, k)
  join public.roles r on r.key = x.k;
  insert into public.customers (organization_id, first_name, last_name, name) values (org_a, 'Test', 'Snapshot', 'Test Snapshot') returning id into cust;
  insert into public.projects (customer_id, name) values (cust, 'Snapshot test') returning id into proj;
  insert into public.client_shares (project_id, client_id) values (proj, cli);

  snap := jsonb_build_object('project_id', proj, 'project_version', null, 'input_hash', 'hash-first', 'calculation_version', 1,
    'engine_version', 1, 'status', 'ready', 'error_count', 0, 'warning_count', 0, 'settings', '{}'::jsonb, 'result', '{}'::jsonb);

  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1;
  first_id := public.store_manufacturing_snapshot(snap);
  again := public.store_manufacturing_snapshot(snap);
  select count(*) into n from public.manufacturing_snapshots where project_id = proj;
  if again is distinct from first_id or n <> 1 then failures := failures || format('the same input was stored twice (%s rows)', n); end if;

  checks := checks + 1;
  changed := public.store_manufacturing_snapshot(snap || '{"input_hash": "hash-second"}');
  back := public.store_manufacturing_snapshot(snap);
  select count(*) into n from public.manufacturing_snapshots where project_id = proj;
  if changed = first_id or back = first_id or back = changed or n <> 3 then
    failures := failures || format('a design changed and changed back must be the newest again (%s rows)', n);
  end if;
  execute 'reset role';

  -- another firm and the client of the project
  for who in select * from (values (admin_b, 'another firm'), (cli, 'the client')) x(id, label) loop
    checks := checks + 1;
    perform set_config('request.jwt.claims', json_build_object('sub', who.id, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      again := public.store_manufacturing_snapshot(snap || '{"input_hash": "hash-other"}');
      failures := failures || format('%s stored workshop data', who.label);
    exception when insufficient_privilege then null;
    end;
    execute 'reset role';
  end loop;

  checks := checks + 1;
  if has_function_privilege('anon', 'public.store_manufacturing_snapshot(jsonb)', 'execute') then
    failures := failures || 'anonymous users can call the function'::text;
  end if;

  if cardinality(failures) = 0 then
    raise exception 'SNAPSHOT ONCE TEST PASSED (% checks)', checks;
  else
    raise exception 'SNAPSHOT ONCE TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
  end if;
end;
$$;
