-- Project appointments: staff-only table, narrow portal function, against the real database.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/appointments_test.sql`,
-- the SQL editor or MCP execute_sql). It creates throwaway users and data, then ALWAYS raises an exception so the
-- transaction rolls back and nothing is left behind. The final error message is the report.

do $$
declare
  org_id uuid;
  admin_id uuid := gen_random_uuid();
  emp1_id  uuid := gen_random_uuid();
  cli1_id  uuid := gen_random_uuid();
  cli2_id  uuid := gen_random_uuid();
  cust1 uuid; proj1 uuid; proj2 uuid; appt1 uuid;
  n bigint; keys text[];
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ap-admin@test.invalid', '{}', now(), now(), now()),
    (emp1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ap-emp1@test.invalid',  '{}', now(), now(), now()),
    (cli1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ap-cli1@test.invalid',  '{}', now(), now(), now()),
    (cli2_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ap-cli2@test.invalid',  '{}', now(), now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, emp1_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp1_id, 'employee'), (cli1_id, 'client'), (cli2_id, 'client')) x(u, k)
  join public.roles r on r.key = x.k;

  insert into public.customers (organization_id, first_name, last_name, name) values (org_id, 'Appt', 'Customer', 'x') returning id into cust1;
  insert into public.projects (customer_id, code, name) values (cust1, 'AP-P1', 'Kitchen AP') returning id into proj1;
  insert into public.projects (customer_id, code, name) values (cust1, 'AP-P2', 'Wardrobe AP') returning id into proj2;
  insert into public.project_members (project_id, user_id, member_role) values (proj1, emp1_id, 'designer');
  insert into public.client_shares (project_id, client_id) values (proj1, cli1_id), (proj2, cli2_id);

  -- ---------------------------------------------------------------- admin creates appointments
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.project_appointments (project_id, kind, starts_at, ends_at, notes)
  values (proj1, 'measurement', now() + interval '1 day', now() + interval '1 day 1 hour', 'SECRET staff note P1')
  returning id into appt1;
  insert into public.project_appointments (project_id, kind, starts_at, ends_at, notes)
  values (proj2, 'meeting', now() + interval '2 days', now() + interval '2 days 1 hour', 'SECRET staff note P2');
  execute 'reset role';

  -- ---------------------------------------------------------------- employee (member of P1 only)
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  select count(*) into n from public.project_appointments;
  if n <> 1 then failures := failures || format('employee sees %s appointments (expected 1)', n); end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- client 1 (share on P1)
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1;
  select count(*) into n from public.project_appointments;
  if n <> 0 then failures := failures || format('client reads the appointments table directly (%s rows)', n); end if;

  checks := checks + 1;
  select count(*) into n from public.portal_appointments(proj1);
  if n <> 1 then failures := failures || format('client sees %s own appointments via portal_appointments (expected 1)', n); end if;

  checks := checks + 1;
  select array_agg(k order by k) into keys
  from public.portal_appointments(proj1) r, jsonb_object_keys(to_jsonb(r)) k;
  if keys is distinct from array['ends_at', 'id', 'kind', 'starts_at', 'status'] then
    failures := failures || format('portal_appointments returns columns %s', keys);
  end if;

  checks := checks + 1;
  select count(*) into n from public.portal_appointments(proj1) r where to_jsonb(r)::text like '%SECRET%';
  if n <> 0 then failures := failures || 'portal_appointments leaks notes'::text; end if;

  checks := checks + 1;
  select count(*) into n from public.portal_appointments(proj2);
  if n <> 0 then failures := failures || format('client reads another project''s appointments (%s rows)', n); end if;

  checks := checks + 1;
  begin
    insert into public.project_appointments (project_id, kind, starts_at, ends_at)
    values (proj1, 'meeting', now() + interval '3 days', now() + interval '3 days 1 hour');
    failures := failures || 'client can insert appointments'::text;
  exception when insufficient_privilege then null; end;

  checks := checks + 1;
  update public.project_appointments set starts_at = starts_at + interval '1 hour' where id = appt1;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || 'client can update appointments'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- anon
  checks := checks + 1;
  execute 'set local role anon';
  begin
    perform public.portal_appointments(proj1);
    failures := failures || 'anon can call portal_appointments'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ---------------------------------------------------------------- report (always rolls back)
  if cardinality(failures) = 0 then
    raise exception 'APPOINTMENTS TEST PASSED (% checks)', checks;
  else
    raise exception 'APPOINTMENTS TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
  end if;
end;
$$;
