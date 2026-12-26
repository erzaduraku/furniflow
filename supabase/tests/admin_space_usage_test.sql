-- admin_space_usage(): admins get the database and storage sizes, employees and clients get an error.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/admin_space_usage_test.sql`,
-- the SQL editor or MCP execute_sql). It ALWAYS raises an exception at the end so the transaction rolls back; the final
-- error message is the report.

do $$
declare
  org_id uuid;
  admin_id uuid := gen_random_uuid();
  emp_id   uuid := gen_random_uuid();
  cli_id   uuid := gen_random_uuid();
  db_bytes bigint; files_bytes bigint;
  who text;
  denied boolean;
  checks int := 0;
  failures text[] := '{}';
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'su-admin@test.invalid', '{}', now(), now(), now()),
    (emp_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'su-emp@test.invalid',   '{}', now(), now(), now()),
    (cli_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'su-cli@test.invalid',   '{}', now(), now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, emp_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp_id, 'employee'), (cli_id, 'client')) x(u, k)
  join public.roles r on r.key = x.k;

  -- admin: real numbers
  checks := checks + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select database_bytes, storage_bytes into db_bytes, files_bytes from public.admin_space_usage();
  execute 'reset role';
  if db_bytes is null or db_bytes <= 0 or files_bytes is null or files_bytes < 0 then
    failures := failures || format('admin got db=%s storage=%s', db_bytes, files_bytes);
  end if;

  -- employee and client: denied
  foreach who in array array['employee', 'client'] loop
    checks := checks + 1;
    denied := false;
    perform set_config('request.jwt.claims',
      json_build_object('sub', case who when 'employee' then emp_id else cli_id end, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.admin_space_usage();
    exception when insufficient_privilege then
      denied := true;
    end;
    execute 'reset role';
    if not denied then failures := failures || format('%s was not denied', who); end if;
  end loop;

  if array_length(failures, 1) is null then
    raise exception 'admin_space_usage_test: ALL % CHECKS PASSED (rolled back)', checks;
  end if;
  raise exception 'admin_space_usage_test: % of % FAILED: %', array_length(failures, 1), checks, array_to_string(failures, ' | ');
end;
$$;
