-- Walk-in films: RLS, the portal function, storage policies, staleness and the "keep only the new film" cleanup,
-- against the real database.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/walkin_films_test.sql`,
-- the SQL editor or MCP execute_sql). It creates throwaway users and data, then ALWAYS raises an exception so the
-- transaction rolls back and nothing is left behind. The final error message is the report.

do $$
declare
  org_id uuid;
  admin_id uuid := gen_random_uuid();
  emp_id   uuid := gen_random_uuid();
  cli1_id  uuid := gen_random_uuid();
  cli2_id  uuid := gen_random_uuid();
  cust1 uuid; proj1 uuid; proj2 uuid; room1 uuid; room2 uuid; rev1 uuid; rev2 uuid; other uuid;
  dir1 text; dir2 text; stops jsonb := '{"format":"mp4","stops":[]}';
  n bigint; data jsonb;
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'wf-admin@test.invalid', '{}', now(), now(), now()),
    (emp_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'wf-emp@test.invalid',   '{}', now(), now(), now()),
    (cli1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'wf-cli1@test.invalid',  '{}', now(), now(), now()),
    (cli2_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'wf-cli2@test.invalid',  '{}', now(), now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, emp_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp_id, 'employee'), (cli1_id, 'client'), (cli2_id, 'client')) x(u, k)
  join public.roles r on r.key = x.k;

  insert into public.customers (organization_id, first_name, last_name, name) values (org_id, 'Walkin', 'Customer', 'x') returning id into cust1;
  insert into public.projects (customer_id, code, name) values (cust1, 'WF-P1', 'Kitchen WF') returning id into proj1;
  insert into public.projects (customer_id, code, name) values (cust1, 'WF-P2', 'Kitchen WF 2') returning id into proj2;
  update public.projects set status = 'designing' where id in (proj1, proj2);
  insert into public.project_members (project_id, user_id, member_role) values (proj1, emp_id, 'designer');
  insert into public.client_shares (project_id, client_id) values (proj1, cli1_id), (proj2, cli2_id);
  insert into public.rooms (project_id, name, ceiling_height_mm) values (proj1, 'Kitchen', 2600) returning id into room1;
  insert into public.rooms (project_id, name, ceiling_height_mm) values (proj2, 'Kitchen', 2600) returning id into room2;
  insert into public.walls (room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm)
  select r, s, ax, ay, bx, "by" from (values (room1), (room2)) a(r), (values
    (0, 0, 0, 4000, 0), (1, 4000, 0, 4000, 3000), (2, 4000, 3000, 0, 3000), (3, 0, 3000, 0, 0)) w(s, ax, ay, bx, "by");

  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  other := public.publish_design_review(proj2, null, null);
  execute 'reset role';

  -- ================================================================ editor: publishes and makes a film
  perform set_config('request.jwt.claims', json_build_object('sub', emp_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  rev1 := public.publish_design_review(proj1, null, null);
  dir1 := proj1::text || '/' || rev1::text;

  insert into storage.objects (bucket_id, name) values ('walkins', dir1 || '/film.mp4'), ('walkins', dir1 || '/poster.webp');
  insert into public.walkin_films (project_id, design_version_id, film_path, poster_path, stops, is_stale)
  values (proj1, rev1, dir1 || '/film.mp4', dir1 || '/poster.webp', stops, true);
  checks := checks + 1;
  if (select is_stale from public.walkin_films where design_version_id = rev1) then
    failures := failures || 'a film of the latest version is stale'::text;
  end if;
  checks := checks + 1;
  begin
    insert into public.walkin_films (project_id, design_version_id, film_path, poster_path, stops)
    values (proj1, other, proj1::text || '/' || other::text || '/film.mp4', proj1::text || '/' || other::text || '/poster.webp', stops);
    failures := failures || 'film accepted for another project''s version'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    update public.walkin_films set film_path = 'elsewhere/film.mp4' where design_version_id = rev1;
    failures := failures || 'film path outside its own folder accepted'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  begin
    insert into public.walkin_films (project_id, design_version_id, film_path, poster_path, stops)
    values (proj2, other, proj2::text || '/' || other::text || '/film.mp4', proj2::text || '/' || other::text || '/poster.webp', stops);
    failures := failures || 'editor added a film to a project they are not a member of'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ================================================================ clients
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  select count(*) into n from public.walkin_films;
  if n <> 0 then failures := failures || 'client reads the table directly'::text; end if;
  checks := checks + 1;
  data := public.portal_walkin_film(proj1);
  if data ->> 'design_version_id' is distinct from rev1::text or data ? 'created_by' then
    failures := failures || 'portal function does not return the current film'::text;
  end if;
  checks := checks + 1;
  select count(*) into n from storage.objects where bucket_id = 'walkins' and name like dir1 || '/%';
  if n <> 2 then failures := failures || format('client sees %s film objects (expected 2)', n); end if;
  checks := checks + 1;
  begin
    insert into storage.objects (bucket_id, name) values ('walkins', dir1 || '/stop-1.webp');
    failures := failures || 'client uploaded into the walk-in bucket'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', cli2_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if public.portal_walkin_film(proj1) is not null then failures := failures || 'another client reads the film'::text; end if;
  checks := checks + 1;
  select count(*) into n from storage.objects where bucket_id = 'walkins' and name like dir1 || '/%';
  if n <> 0 then failures := failures || 'another client sees the film objects'::text; end if;
  execute 'reset role';

  checks := checks + 1;
  if has_function_privilege('anon', 'public.portal_walkin_film(uuid)', 'execute') or has_table_privilege('anon', 'public.walkin_films', 'select') then
    failures := failures || 'anon has access to walk-in films'::text;
  end if;

  -- ================================================================ a new version makes the film old
  perform set_config('request.jwt.claims', json_build_object('sub', emp_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  rev2 := public.publish_design_review(proj1, null, null);
  dir2 := proj1::text || '/' || rev2::text;
  checks := checks + 1;
  if not (select is_stale from public.walkin_films where design_version_id = rev1) then
    failures := failures || 'publishing a new version did not mark the film old'::text;
  end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if public.portal_walkin_film(proj1) is not null then failures := failures || 'portal shows an old film'::text; end if;
  checks := checks + 1;
  select count(*) into n from storage.objects where bucket_id = 'walkins' and name like dir1 || '/%';
  if n <> 0 then failures := failures || 'client still sees the objects of an old film'::text; end if;
  execute 'reset role';

  -- Withdrawing the newer version (what restore_approved_design does) makes the older film current again.
  update public.design_reviews set status = 'superseded' where id = rev2;
  update public.design_reviews set status = 'approved' where id = rev1;
  checks := checks + 1;
  if (select is_stale from public.walkin_films where design_version_id = rev1) then
    failures := failures || 'film stays old after the newer version was withdrawn'::text;
  end if;
  update public.design_reviews set status = 'superseded' where id = rev1;
  update public.design_reviews set status = 'awaiting_approval' where id = rev2;

  -- ================================================================ new film replaces the old one
  perform set_config('request.jwt.claims', json_build_object('sub', emp_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into storage.objects (bucket_id, name) values ('walkins', dir2 || '/film.mp4'), ('walkins', dir2 || '/poster.webp');
  insert into public.walkin_films (project_id, design_version_id, film_path, poster_path, stops)
  values (proj1, rev2, dir2 || '/film.mp4', dir2 || '/poster.webp', stops)
  on conflict (design_version_id) do update set stops = excluded.stops, created_at = now();
  -- The Storage API sets this before deleting; SQL deletes are refused without it.
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = 'walkins' and name like proj1::text || '/%' and name not like dir2 || '/%';
  delete from public.walkin_films where project_id = proj1 and design_version_id <> rev2;
  checks := checks + 1;
  select count(*) into n from public.walkin_films where project_id = proj1;
  if n <> 1 or (select is_stale from public.walkin_films where design_version_id = rev2) then
    failures := failures || 'old film not removed or new film not current'::text;
  end if;
  checks := checks + 1;
  select count(*) into n from storage.objects where bucket_id = 'walkins' and name like proj1::text || '/%';
  if n <> 2 then failures := failures || format('%s film objects left (expected the 2 new ones)', n); end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if public.portal_walkin_film(proj1) ->> 'design_version_id' is distinct from rev2::text then
    failures := failures || 'portal does not show the new film'::text;
  end if;
  execute 'reset role';

  if cardinality(failures) = 0 then
    raise exception 'WALKIN FILMS TEST PASSED (% checks)', checks;
  end if;
  raise exception 'WALKIN FILMS TEST FAILED: %', array_to_string(failures, '; ');
end $$;
