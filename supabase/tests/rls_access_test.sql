-- RLS and constraint test for FurniFlow.
-- Run the whole file as one statement (Supabase SQL editor or MCP execute_sql).
-- It creates throwaway users and data, checks access per role, then ALWAYS raises an
-- exception so the transaction rolls back and nothing is left in the database.
-- The final error message is the report: "RLS TEST PASSED (n checks)" or a list of failures.

do $$
declare
  admin_id uuid := gen_random_uuid();
  emp1_id  uuid := gen_random_uuid();
  emp2_id  uuid := gen_random_uuid();
  cli1_id  uuid := gen_random_uuid();
  cli2_id  uuid := gen_random_uuid();
  cust1 uuid; cust2 uuid; proj1 uuid; proj2 uuid;
  room1 uuid; room2 uuid; wall1 uuid; wall2 uuid;
  n bigint;
  checks int := 0;
  failures text[] := '{}';
begin
  -- Helper semantics: each check increments `checks`; mismatches are collected in `failures`.

  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-admin@test.invalid', '{"full_name":"Test Admin"}', now(), now()),
    (emp1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-emp1@test.invalid',  '{}', now(), now()),
    (emp2_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-emp2@test.invalid',  '{}', now(), now()),
    (cli1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-cli1@test.invalid',  '{}', now(), now()),
    (cli2_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-cli2@test.invalid',  '{}', now(), now());

  checks := checks + 1;
  select count(*) into n from public.profiles where id in (admin_id, emp1_id, emp2_id, cli1_id, cli2_id);
  if n <> 5 then failures := failures || format('profile trigger created %s/5 profiles', n); end if;

  checks := checks + 1;
  if (select full_name from public.profiles where id = admin_id) is distinct from 'Test Admin' then
    failures := failures || 'profile full_name not copied from metadata'::text;
  end if;

  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp1_id, 'employee'), (emp2_id, 'employee'),
                              (cli1_id, 'client'), (cli2_id, 'client')) v(u, k)
  join public.roles r on r.key = v.k;

  insert into public.customers (first_name, last_name, name, email, city, internal_notes)
    values ('Customer', 'One', 'ignored', 'one@test.invalid', 'Prishtina', 'secret') returning id into cust1;
  insert into public.customers (first_name, last_name, name) values ('Customer', 'Two', 'ignored') returning id into cust2;

  checks := checks + 1;
  if (select name from public.customers where id = cust1) is distinct from 'Customer One' then
    failures := failures || 'customer name not derived from first/last name'::text;
  end if;

  checks := checks + 1;
  begin
    insert into public.customers (first_name, last_name, name, email) values ('Dup', 'Email', 'x', 'ONE@test.invalid');
    failures := failures || 'duplicate active customer email accepted'::text;
  exception when unique_violation then null; end;
  insert into public.projects (customer_id, code, name) values (cust1, 'RLS-P1', 'Project One') returning id into proj1;
  insert into public.projects (customer_id, code, name) values (cust2, 'RLS-P2', 'Project Two') returning id into proj2;
  insert into public.project_financials (project_id, material_cost, quoted_price) values (proj1, 1000, 2500);
  insert into public.project_members (project_id, user_id, member_role) values (proj1, emp1_id, 'designer'), (proj2, emp2_id, 'viewer');
  insert into public.client_shares (project_id, client_id) values (proj1, cli1_id);
  insert into public.rooms (project_id, name, ceiling_height_mm) values (proj1, 'Kitchen', 2600) returning id into room1;
  insert into public.rooms (project_id, name, ceiling_height_mm) values (proj2, 'Bedroom', 2500) returning id into room2;
  insert into public.walls (room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm) values (room1, 0, 0, 0, 4000, 0) returning id into wall1;
  insert into public.walls (room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm) values (room2, 0, 0, 0, 3000, 0) returning id into wall2;
  insert into public.room_openings (wall_id, opening_type, offset_mm, width_mm, height_mm) values (wall1, 'door', 500, 900, 2100);
  insert into public.room_obstacles (room_id, wall_id, obstacle_type, x_mm, y_mm, width_mm, depth_mm, height_mm)
    values (room1, wall1, 'pipe', 100, 0, 50, 50, 2600);

  -- ---------------------------------------------------------------- constraints and guards
  checks := checks + 1;
  begin
    insert into public.project_members (project_id, user_id) values (proj1, cli1_id);
    failures := failures || 'client was added as project member'::text;
  exception when check_violation then null; end;

  checks := checks + 1;
  begin
    insert into public.client_shares (project_id, client_id) values (proj2, emp1_id);
    failures := failures || 'project shared with an employee'::text;
  exception when check_violation then null; end;

  checks := checks + 1;
  begin
    insert into public.walls (room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm) values (room1, 1, 5, 5, 5, 5);
    failures := failures || 'zero-length wall accepted'::text;
  exception when check_violation then null; end;

  checks := checks + 1;
  begin
    insert into public.rooms (project_id, name, ceiling_height_mm) values (proj1, 'Bad', 10);
    failures := failures || 'invalid ceiling height accepted'::text;
  exception when check_violation then null; end;

  checks := checks + 1;
  begin
    insert into public.room_obstacles (room_id, wall_id, obstacle_type, x_mm, y_mm, width_mm, depth_mm, height_mm)
      values (room1, wall2, 'column', 0, 0, 10, 10, 10);
    failures := failures || 'obstacle linked to a wall of another room'::text;
  exception when check_violation then null; end;

  checks := checks + 1;
  begin
    insert into public.projects (customer_id, code, name) values (cust1, 'RLS-P1', 'Duplicate');
    failures := failures || 'duplicate project code accepted'::text;
  exception when unique_violation then null; end;

  checks := checks + 1;
  begin
    delete from public.customers where id = cust1;
    failures := failures || 'customer with projects was deleted'::text;
  exception when foreign_key_violation then null; end;

  checks := checks + 1;
  begin
    update public.rooms set project_id = proj2 where id = room1;
    failures := failures || 'room moved to another project'::text;
  exception when check_violation then null; end;

  -- ---------------------------------------------------------------- admin
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1; select count(*) into n from public.projects where id in (proj1, proj2);
  if n <> 2 then failures := failures || format('admin sees %s/2 projects', n); end if;
  checks := checks + 1; select count(*) into n from public.project_financials where project_id = proj1;
  if n <> 1 then failures := failures || 'admin cannot read financials'::text; end if;
  checks := checks + 1; select count(*) into n from public.audit_logs where project_id in (proj1, proj2);
  if n = 0 then failures := failures || 'admin sees no audit logs'::text; end if;

  checks := checks + 1;
  begin
    insert into public.user_roles (user_id, role_id) select admin_id, id from public.roles where key = 'employee';
    failures := failures || 'admin changed own roles'::text;
  exception when insufficient_privilege then null; end;

  checks := checks + 1;
  delete from public.user_roles where user_id = admin_id;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || 'admin removed own role'::text; end if;

  execute 'reset role';

  -- ---------------------------------------------------------------- employee 1 (designer on P1)
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1; select count(*) into n from public.projects where id in (proj1, proj2);
  if n <> 1 then failures := failures || format('employee sees %s projects (expected 1)', n); end if;
  checks := checks + 1; select count(*) into n from public.customers where id in (cust1, cust2);
  if n <> 1 then failures := failures || format('employee sees %s customers (expected 1)', n); end if;
  checks := checks + 1;
  begin
    insert into public.customers (first_name, last_name, name) values ('Emp', 'Created', 'x');
    failures := failures || 'employee created a customer'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  update public.customers set deleted_at = now(), internal_notes = 'x' where id = cust1;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || 'employee updated or archived a customer'::text; end if;
  checks := checks + 1; select count(*) into n from public.project_financials;
  if n <> 0 then failures := failures || 'employee can read financials'::text; end if;
  checks := checks + 1; select count(*) into n from public.rooms where id in (room1, room2);
  if n <> 1 then failures := failures || format('employee sees %s rooms (expected 1)', n); end if;
  checks := checks + 1; select count(*) into n from public.audit_logs;
  if n <> 0 then failures := failures || 'employee can read audit logs'::text; end if;

  checks := checks + 1;
  update public.rooms set name = 'Kitchen v2' where id = room1;
  get diagnostics n = row_count;
  if n <> 1 then failures := failures || 'designer cannot edit room on assigned project'::text; end if;

  checks := checks + 1;
  update public.rooms set name = 'Hacked' where id = room2;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || 'employee edited room on unassigned project'::text; end if;

  checks := checks + 1;
  begin
    update public.projects set customer_id = cust2 where id = proj1;
    failures := failures || 'employee changed project customer'::text;
  exception when insufficient_privilege then null; end;

  checks := checks + 1;
  begin
    insert into public.projects (customer_id, code, name) values (cust1, 'RLS-P3', 'Nope');
    failures := failures || 'employee created a project'::text;
  exception when insufficient_privilege then null; end;

  checks := checks + 1;
  begin
    insert into public.user_roles (user_id, role_id) select emp1_id, id from public.roles where key = 'admin';
    failures := failures || 'employee granted self admin'::text;
  exception when insufficient_privilege then null; end;

  execute 'reset role';

  -- ---------------------------------------------------------------- employee 2 (viewer on P2)
  perform set_config('request.jwt.claims', json_build_object('sub', emp2_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1;
  update public.rooms set name = 'Viewer edit' where id = room2;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || 'viewer edited a room'::text; end if;
  checks := checks + 1; select count(*) into n from public.walls where id = wall2;
  if n <> 1 then failures := failures || 'viewer cannot read walls of assigned project'::text; end if;

  execute 'reset role';

  -- ---------------------------------------------------------------- client 1 (P1 shared)
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1; select count(*) into n from public.projects where id in (proj1, proj2);
  if n <> 1 then failures := failures || format('client sees %s projects (expected 1)', n); end if;
  checks := checks + 1; select count(*) into n from public.project_financials;
  if n <> 0 then failures := failures || 'client can read financials'::text; end if;
  checks := checks + 1; select count(*) into n from public.customers;
  if n <> 0 then failures := failures || 'client can read customers'::text; end if;
  checks := checks + 1; select count(*) into n from public.customer_cities();
  if n <> 0 then failures := failures || 'client can list customer cities'::text; end if;
  checks := checks + 1; select count(*) into n from public.project_members;
  if n <> 0 then failures := failures || 'client can read project members'::text; end if;
  checks := checks + 1; select count(*) into n from public.room_openings o join public.walls w on w.id = o.wall_id where w.room_id = room1;
  if n <> 1 then failures := failures || 'client cannot read openings of shared project'::text; end if;
  checks := checks + 1; select count(*) into n from public.profiles;
  if n <> 1 then failures := failures || format('client sees %s profiles (expected 1)', n); end if;

  checks := checks + 1;
  update public.rooms set name = 'Client edit' where id = room1;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || 'client edited a room'::text; end if;

  checks := checks + 1;
  update public.profiles set full_name = 'Client One' where id = cli1_id;
  get diagnostics n = row_count;
  if n <> 1 then failures := failures || 'client cannot edit own name'::text; end if;

  checks := checks + 1;
  begin
    update public.profiles set is_active = false where id = cli1_id;
    failures := failures || 'client changed own is_active'::text;
  exception when insufficient_privilege then null; end;

  checks := checks + 1;
  begin
    insert into public.user_roles (user_id, role_id) select cli1_id, id from public.roles where key = 'admin';
    failures := failures || 'client granted self admin'::text;
  exception when insufficient_privilege then null; end;

  execute 'reset role';

  -- ---------------------------------------------------------------- client 2 (nothing shared)
  perform set_config('request.jwt.claims', json_build_object('sub', cli2_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1; select count(*) into n from public.projects;
  if n <> 0 then failures := failures || 'unshared client sees projects'::text; end if;
  checks := checks + 1; select count(*) into n from public.rooms;
  if n <> 0 then failures := failures || 'unshared client sees rooms'::text; end if;

  execute 'reset role';

  -- ---------------------------------------------------------------- revoked share
  perform set_config('request.jwt.claims', '', true); -- act as owner again: reset role keeps the last user's claims
  update public.client_shares set revoked_at = now() where project_id = proj1 and client_id = cli1_id;
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1; select count(*) into n from public.projects;
  if n <> 0 then failures := failures || 'client still sees project after revocation'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- deactivated employee
  perform set_config('request.jwt.claims', '', true); -- act as owner again: reset role keeps the last user's claims
  update public.profiles set is_active = false where id = emp1_id;
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1; select count(*) into n from public.projects;
  if n <> 0 then failures := failures || 'deactivated employee still sees projects'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- anonymous
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  checks := checks + 1;
  begin
    select count(*) into n from public.projects;
    failures := failures || 'anon can query projects'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ---------------------------------------------------------------- report (always rolls back)
  if cardinality(failures) = 0 then
    raise exception 'RLS TEST PASSED (% checks)', checks;
  else
    raise exception 'RLS TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
  end if;
end;
$$;
