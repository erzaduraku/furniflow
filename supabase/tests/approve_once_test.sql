-- The client approves once, against the real database: design and offer are decided together or not at all, the order
-- is visible only for a shared project, and only the firm learns which projects wait for a price.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/approve_once_test.sql`,
-- the SQL editor or MCP execute_sql). It creates throwaway users and data, then ALWAYS raises an exception so the
-- transaction rolls back and nothing is left behind. The final error message is the report.

do $$
declare
  org_a uuid;
  admin_a uuid := gen_random_uuid();
  emp_a   uuid := gen_random_uuid();
  cli     uuid := gen_random_uuid();
  other   uuid := gen_random_uuid();
  org_b uuid;
  admin_b uuid := gen_random_uuid();
  snap uuid; ord uuid;
  cust uuid; proj uuid[] := '{}'; p uuid; quote uuid[] := '{}'; rev uuid[] := '{}'; q uuid; r uuid; ver uuid; appr uuid;
  h text := md5('approve-once');
  i int;
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', e || '@test.invalid', '{}', now(), now(), now()
  from (values (admin_a, 'ao-admin'), (emp_a, 'ao-emp'), (cli, 'ao-client'), (other, 'ao-other'), (admin_b, 'ao-admin-b')) x(u, e);
  insert into public.organizations (name) values ('Approve firm') returning id into org_a;
  update public.profiles set organization_id = org_a where id in (admin_a, emp_a);
  insert into public.organizations (name) values ('Other firm') returning id into org_b;
  update public.profiles set organization_id = org_b where id = admin_b;
  insert into public.user_roles (user_id, role_id)
  select u, ro.id from (values (admin_a, 'admin'), (emp_a, 'employee'), (cli, 'client'), (other, 'client'), (admin_b, 'admin')) x(u, k)
  join public.roles ro on ro.key = x.k;

  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  insert into public.customers (first_name, last_name, name) values ('Arta', 'Krasniqi', 'x') returning id into cust;
  -- 1: valid offer · 2: expired offer · 3: no offer · 4: offer not shared · 5: the client asks for a change
  for i in 1..5 loop
    insert into public.projects (customer_id, name) values (cust, 'Approve ' || i) returning id into p;
    proj := proj || p;
    insert into public.project_members (project_id, user_id, member_role) values (p, emp_a, 'designer');
    insert into public.client_shares (project_id, client_id) values (p, cli);
    q := null;
    if i <> 3 then
      insert into public.quotations (project_id, customer_id, currency, subtotal, total_amount, pricing_complete, valid_until)
        values (p, cust, 'EUR', 100, 100, true, current_date + 30) returning id into q;
      insert into public.quotation_items (quotation_id, description, category, quantity, unit, unit_price, total_price)
        values (q, 'Work', 'labor', 1, 'pcs', 100, 100);
      update public.quotations set status = 'sent' where id = q;
      if i <> 4 then update public.quotations set shared_with_client = true where id = q; end if;
    end if;
    quote := array_append(quote, q);
    insert into public.project_versions (project_id, version_number, label) values (p, 50, 'Review') returning id into ver;
    insert into public.design_reviews (project_id, review_number, project_version_id, quotation_id, design_snapshot, design_hash)
      values (p, 1, ver, q, '{}', h) returning id into r;
    rev := rev || r;
  end loop;
  -- The offer of project 2 expired after it was sent. A sent offer cannot be edited, so the guard is off for this one
  -- statement; the whole transaction rolls back.
  alter table public.quotations disable trigger quotation_before_update;
  update public.quotations set valid_until = current_date - 1 where id = quote[2];
  alter table public.quotations enable trigger quotation_before_update;

  -- ---------------------------------------------------------------- the client
  perform set_config('request.jwt.claims', json_build_object('sub', cli, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1;
  begin
    perform public.respond_to_quotation(quote[1], 'accepted', null);
    failures := failures || 'offer accepted without approving its design'::text;
  exception when object_not_in_prerequisite_state then null; end;

  checks := checks + 1;
  begin
    perform public.decide_design_review(rev[1], 'approved', null, null, 'M0 0<script>');
    failures := failures || 'a signature with other characters was stored'::text;
  exception when check_violation then null; end;

  appr := public.decide_design_review(rev[1], 'approved', null, null, 'M10 20 L30 40');
  checks := checks + 1;
  if (select status from public.quotations where id = quote[1]) <> 'accepted' then failures := failures || 'approval did not accept the offer'::text; end if;
  checks := checks + 1;
  if not exists (select 1 from public.design_approvals a where a.id = appr and a.quotation_id = quote[1] and a.signer_name = 'Arta Krasniqi'
                 and a.signature = 'M10 20 L30 40' and a.recorded_by = cli and a.client_id = cli) then
    failures := failures || 'approval lacks name, offer, signature or person'::text;
  end if;

  checks := checks + 1;
  begin
    perform public.decide_design_review(rev[2], 'approved', null);
    failures := failures || 'approved with an expired offer'::text;
  exception when object_not_in_prerequisite_state then null; end;
  checks := checks + 1;
  if (select status from public.design_reviews where id = rev[2]) <> 'awaiting_approval' then failures := failures || 'a refused approval still changed the design'::text; end if;

  checks := checks + 1;
  begin
    perform public.decide_design_review(rev[4], 'approved', null);
    failures := failures || 'approved with an offer that is not shared'::text;
  exception when object_not_in_prerequisite_state then null; end;

  appr := public.decide_design_review(rev[3], 'approved', null);
  checks := checks + 1;
  if (select quotation_id from public.design_approvals where id = appr) is not null then failures := failures || 'approval without an offer got one'::text; end if;

  perform public.decide_design_review(rev[5], 'changes_requested', 'another colour');
  checks := checks + 1;
  begin
    perform public.respond_to_quotation(quote[5], 'accepted', null);
    failures := failures || 'offer accepted although its design was sent back'::text;
  exception when object_not_in_prerequisite_state then null; end;
  execute 'reset role';

  -- ---------------------------------------------------------------- staff record for the client
  perform set_config('request.jwt.claims', json_build_object('sub', emp_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    perform public.decide_design_review(rev[4], 'approved', 'by phone', cli);
    failures := failures || 'an employee accepted an offer for the client'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  update public.quotations set shared_with_client = true where id = quote[4];
  perform set_config('request.jwt.claims', json_build_object('sub', admin_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  appr := public.decide_design_review(rev[4], 'approved', 'by phone', cli, 'M1 1 L2 2');
  checks := checks + 1;
  if not exists (select 1 from public.design_approvals a where a.id = appr and a.recorded_by = admin_a and a.client_id = cli and a.signature is null) then
    failures := failures || 'a recorded approval does not say who did it, or carries a signature'::text;
  end if;
  checks := checks + 1;
  if (select status from public.quotations where id = quote[4]) <> 'accepted' then failures := failures || 'recorded approval did not accept the offer'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- an order for project 1
  insert into public.manufacturing_snapshots (project_id, input_hash, calculation_version, engine_version, status, settings, result)
    values (proj[1], 'hash-approve-once', 1, 1, 'ready', '{}', '{}') returning id into snap;
  -- An order needs an approved project and a pre-production check; here the admin overrides the check.
  update public.projects set status = 'designing' where id = proj[1];
  update public.projects set status = 'waiting_for_client_approval' where id = proj[1];
  update public.projects set status = 'approved' where id = proj[1];
  insert into public.preproduction_checks (project_id, item, done_at, note) values (proj[1], 'override', now(), 'test');
  -- The design hash of the review is made up, so the order is created before that review counts.
  update public.design_reviews set status = 'superseded' where id = rev[1];
  insert into public.production_orders (project_id, manufacturing_snapshot_id, source_input_hash) values (proj[1], snap, 'x') returning id into ord;
  update public.design_reviews set status = 'approved' where id = rev[1];
  insert into public.installations (production_order_id, planned_start, planned_end, address)
    values (ord, now() + interval '5 days', now() + interval '5 days 4 hours', 'Street');

  perform set_config('request.jwt.claims', json_build_object('sub', cli, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if not exists (select 1 from public.portal_order(proj[1]) o where o.stage = 'design_approved' and o.install_start is not null) then
    failures := failures || 'the client does not see the order of the shared project'::text;
  end if;
  checks := checks + 1;
  if exists (select 1 from public.production_orders) then failures := failures || 'client reads production orders'::text; end if;
  checks := checks + 1;
  if exists (select 1 from public.projects_awaiting_price(proj)) then failures := failures || 'a client asks who waits for a price'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- waiting for a price
  perform set_config('request.jwt.claims', json_build_object('sub', emp_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if (select array_agg(x) from public.projects_awaiting_price(proj) x) is distinct from array[proj[3]] then
    failures := failures || 'the wrong projects wait for a price'::text;
  end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', admin_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if exists (select 1 from public.projects_awaiting_price(proj)) then failures := failures || 'another firm learns who waits for a price'::text; end if;
  checks := checks + 1;
  if exists (select 1 from public.portal_order(proj[1])) then failures := failures || 'another firm sees the order'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- another client
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    perform public.decide_design_review(rev[2], 'approved', null);
    failures := failures || 'another client decided'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  if exists (select 1 from public.portal_order(proj[1])) then failures := failures || 'another client sees the order'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- the share is revoked
  update public.client_shares set revoked_at = now() where project_id = proj[1];
  perform set_config('request.jwt.claims', json_build_object('sub', cli, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  if exists (select 1 from public.portal_order(proj[1])) then failures := failures || 'a revoked share still sees the order'::text; end if;
  execute 'reset role';

  raise exception 'approve_once_test: % checks, % failed %', checks, coalesce(array_length(failures, 1), 0), failures;
end $$;
