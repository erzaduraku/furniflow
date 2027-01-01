-- Default legs and edging of new cabinets: admins save them, staff of the same firm read them, clients and other firms do not.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/new_cabinet_defaults_test.sql`,
-- the SQL editor or MCP execute_sql). It ALWAYS raises an exception at the end so the transaction rolls back; the final
-- error message is the report.

do $$
declare
  org_a uuid; org_b uuid;
  admin_a uuid := gen_random_uuid();
  emp_a   uuid := gen_random_uuid();
  emp_b   uuid := gen_random_uuid();
  cli     uuid := gen_random_uuid();
  got jsonb;
  n int;
  denied boolean;
  checks int := 0;
  failures text[] := '{}';
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', e, '{}', now(), now(), now()
  from (values (admin_a, 'nc-admin@test.invalid'), (emp_a, 'nc-emp@test.invalid'), (emp_b, 'nc-emp-b@test.invalid'), (cli, 'nc-cli@test.invalid')) x(u, e);
  insert into public.organizations (name) values ('Defaults A') returning id into org_a;
  insert into public.organizations (name) values ('Defaults B') returning id into org_b;
  update public.profiles set organization_id = org_a where id in (admin_a, emp_a);
  update public.profiles set organization_id = org_b where id = emp_b;
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_a, 'admin'), (emp_a, 'employee'), (emp_b, 'employee'), (cli, 'client')) x(u, k)
  join public.roles r on r.key = x.k;
  insert into public.materials (organization_id, id, name, category, thickness_mm) values
    (org_a, 'test:abs-2', 'ABS 2 mm', 'edge_banding', 2),
    (org_b, 'test:abs-b', 'ABS B',    'edge_banding', 2);

  -- the admin saves both values
  checks := checks + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.workshop_settings set default_leg_height_mm = 120, default_edge_banding_id = 'test:abs-2' where singleton;
  get diagnostics n = row_count;
  execute 'reset role';
  if n <> 1 then failures := failures || format('admin changed %s rows', n); end if;

  -- a material of another firm and legs out of range are refused
  checks := checks + 1;
  denied := false;
  begin
    update public.workshop_settings set default_edge_banding_id = 'test:abs-b' where organization_id = org_a;
  exception when foreign_key_violation then denied := true;
  end;
  if not denied then failures := failures || 'edging of another firm was accepted'::text; end if;
  checks := checks + 1;
  denied := false;
  begin
    update public.workshop_settings set default_leg_height_mm = 20 where organization_id = org_a;
  exception when check_violation then denied := true;
  end;
  if not denied then failures := failures || 'legs of 20 mm were accepted'::text; end if;

  -- an employee of the firm reads them through the function, but cannot change them
  checks := checks + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', emp_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  got := public.workshop_hardware_rules() -> 'newCabinets';
  update public.workshop_settings set default_leg_height_mm = 150 where singleton;
  get diagnostics n = row_count;
  execute 'reset role';
  if got is distinct from '{"legHeightMm": 120, "edgeBanding": {"materialId": "test:abs-2", "thicknessMm": 2}}'::jsonb then
    failures := failures || format('employee got %s', got);
  end if;
  if n <> 0 then failures := failures || 'an employee changed the settings'::text; end if;

  -- another firm keeps its own values; a client gets nothing
  checks := checks + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', emp_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  got := public.workshop_hardware_rules() -> 'newCabinets';
  execute 'reset role';
  if got is distinct from '{"legHeightMm": 100, "edgeBanding": null}'::jsonb then failures := failures || format('firm B got %s', got); end if;
  checks := checks + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', cli, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  got := public.workshop_hardware_rules();
  execute 'reset role';
  if got is not null then failures := failures || format('client got %s', got); end if;

  -- deleting the material clears only the edging
  checks := checks + 1;
  delete from public.materials where organization_id = org_a and id = 'test:abs-2';
  if not exists (select 1 from public.workshop_settings where organization_id = org_a and default_edge_banding_id is null and default_leg_height_mm = 120) then
    failures := failures || 'deleting the material did not clear only the edging'::text;
  end if;

  if array_length(failures, 1) is null then
    raise exception 'new_cabinet_defaults_test: ALL % CHECKS PASSED (rolled back)', checks;
  end if;
  raise exception 'new_cabinet_defaults_test: % of % FAILED: %', array_length(failures, 1), checks, array_to_string(failures, ' | ');
end;
$$;
