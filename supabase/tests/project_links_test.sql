-- The client link without an account, against the real database: another project, another firm, an expired, a revoked
-- and a used link show nothing.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/project_links_test.sql`,
-- the SQL editor or MCP execute_sql). It creates throwaway users and data, then ALWAYS raises an exception so the
-- transaction rolls back and nothing is left behind. The final error message is the report.

do $$
declare
  org_a uuid; org_b uuid;
  admin_a uuid := gen_random_uuid();
  emp_a   uuid := gen_random_uuid();
  admin_b uuid := gen_random_uuid();
  phone1  uuid := gen_random_uuid();
  phone2  uuid := gen_random_uuid();
  cust uuid; proj1 uuid; proj2 uuid; link1 uuid;
  t1 text := 'link-one-' || replace(gen_random_uuid()::text, '-', '');
  t2 text := 'link-two-' || replace(gen_random_uuid()::text, '-', '');
  t3 text := 'link-old-' || replace(gen_random_uuid()::text, '-', '');
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (admin_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pl-admin-a@test.invalid', '{}', now(), now(), now()),
    (emp_a,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pl-emp-a@test.invalid',   '{}', now(), now(), now()),
    (admin_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pl-admin-b@test.invalid', '{}', now(), now(), now());
  -- Anonymous users: no email.
  insert into auth.users (id, instance_id, aud, role, raw_user_meta_data, is_anonymous, created_at, updated_at) values
    (phone1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '{}', true, now(), now()),
    (phone2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '{}', true, now(), now());
  insert into public.organizations (name) values ('Link firm A') returning id into org_a;
  insert into public.organizations (name) values ('Link firm B') returning id into org_b;
  update public.profiles set organization_id = org_a where id in (admin_a, emp_a);
  update public.profiles set organization_id = org_b where id = admin_b;
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_a, 'admin'), (emp_a, 'employee'), (admin_b, 'admin')) x(u, k) join public.roles r on r.key = x.k;
  insert into public.customers (organization_id, first_name, last_name, name) values (org_a, 'Link', 'Customer', 'x') returning id into cust;
  insert into public.projects (customer_id, code, name) values (cust, 'PL-P1', 'Kitchen PL') returning id into proj1;
  insert into public.projects (customer_id, code, name) values (cust, 'PL-P2', 'Wardrobe PL') returning id into proj2;
  insert into public.project_members (project_id, user_id, member_role) values (proj1, emp_a, 'designer');
  insert into public.project_links (project_id, token_hash, created_at, expires_at)
  values (proj1, encode(sha256(convert_to(t3, 'UTF8')), 'hex'), now() - interval '8 days', now() - interval '1 day');

  -- ---------------------------------------------------------------- who may make a link
  perform set_config('request.jwt.claims', json_build_object('sub', emp_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    insert into public.project_links (project_id, token_hash, expires_at) values (proj1, repeat('b', 64), now() + interval '6 days');
    failures := failures || 'an employee made a link'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    insert into public.project_links (project_id, token_hash, expires_at) values (proj1, repeat('c', 64), now() + interval '6 days');
    failures := failures || 'another firm made a link'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  if exists (select 1 from public.project_links where project_id = proj1) then failures := failures || 'another firm sees links'::text; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.project_links (project_id, token_hash, expires_at)
  values (proj1, encode(sha256(convert_to(t1, 'UTF8')), 'hex'), now() + interval '6 days') returning id into link1;
  insert into public.project_links (project_id, token_hash, expires_at)
  values (proj2, encode(sha256(convert_to(t2, 'UTF8')), 'hex'), now() + interval '6 days');
  checks := checks + 1;
  begin
    insert into public.project_links (project_id, token_hash, expires_at) values (proj1, repeat('d', 64), now() + interval '30 days');
    failures := failures || 'a link longer than 7 days'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    perform public.open_project_link(t1);
    failures := failures || 'staff opened a client link'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ---------------------------------------------------------------- a phone without an account
  perform set_config('request.jwt.claims', json_build_object('sub', phone1, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if exists (select 1 from public.projects) then failures := failures || 'an anonymous user sees projects before any link'::text; end if;
  checks := checks + 1;
  begin
    update public.profiles set organization_id = org_a where id = phone1;
    failures := failures || 'an anonymous user joined a firm'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    perform public.open_project_link(t3);
    failures := failures || 'an expired link opened'::text;
  exception when no_data_found then null; end;
  checks := checks + 1;
  if public.open_project_link(t1) <> proj1 then failures := failures || 'the link opened another project'::text; end if;
  checks := checks + 1;
  if not exists (select 1 from public.projects where id = proj1) then failures := failures || 'the project is not visible after opening'::text; end if;
  checks := checks + 1;
  if exists (select 1 from public.projects where id = proj2) then failures := failures || 'another project is visible'::text; end if;
  checks := checks + 1;
  if public.open_project_link(t1) <> proj1 then failures := failures || 'the same phone cannot tap again'::text; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', phone2, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if public.check_project_link(t1) then failures := failures || 'a used link still checks as good'::text; end if;
  checks := checks + 1;
  begin
    perform public.open_project_link(t1);
    failures := failures || 'a used link opened on another phone'::text;
  exception when no_data_found then null; end;
  checks := checks + 1;
  if exists (select 1 from public.projects) then failures := failures || 'the second phone sees a project'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- revoking
  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.project_links set revoked_at = now() where id = link1;
  update public.project_links set revoked_at = now() where project_id = proj2;
  checks := checks + 1;
  begin
    update public.project_links set revoked_at = null where id = link1;
    failures := failures || 'a revoked link came back'::text;
  exception when check_violation then null; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', phone1, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if exists (select 1 from public.projects where id = proj1) then failures := failures || 'revoking left the phone with access'::text; end if;
  checks := checks + 1;
  begin
    perform public.open_project_link(t2);
    failures := failures || 'a revoked link opened'::text;
  exception when no_data_found then null; end;
  execute 'reset role';

  raise exception 'project_links_test: % checks, % failed %', checks, coalesce(array_length(failures, 1), 0), failures;
end $$;
