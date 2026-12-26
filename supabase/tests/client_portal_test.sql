-- Client portal: invitations, design reviews/approvals, change requests, quotation responses, notifications, timeline
-- and the tightened design access, against the real database.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/client_portal_test.sql`,
-- the SQL editor or MCP execute_sql). It creates throwaway users and data, then ALWAYS raises an exception so the
-- transaction rolls back and nothing is left behind. The final error message is the report.

do $$
declare
  org_id uuid;
  admin_id uuid := gen_random_uuid();
  emp1_id  uuid := gen_random_uuid();
  cli1_id  uuid := gen_random_uuid();
  cli2_id  uuid := gen_random_uuid();
  new_id   uuid := gen_random_uuid();
  cust1 uuid; proj1 uuid; proj2 uuid; room1 uuid; room2 uuid; snap_ok uuid;
  q1 uuid; rev1 uuid; rev2 uuid; rev3 uuid; appr uuid; cr1 uuid; cr2 uuid; notif uuid; inv1 uuid;
  token text := 'test-token-' || replace(gen_random_uuid()::text, '-', '');
  n bigint; txt text; ok boolean;
  items jsonb; header jsonb;
  checks int := 0;
  failures text[] := '{}';
begin
  -- ---------------------------------------------------------------- setup (as owner)
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (admin_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cp-admin@test.invalid', '{}', now(), now(), now()),
    (emp1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cp-emp1@test.invalid',  '{}', now(), now(), now()),
    (cli1_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cp-cli1@test.invalid',  '{}', now(), now(), now()),
    (cli2_id,  '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cp-cli2@test.invalid',  '{}', now(), now(), now()),
    (new_id,   '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cp-new@test.invalid',   '{}', now(), now(), now());
  insert into public.organizations (name) values ('Test firm') returning id into org_id;
  update public.profiles set organization_id = org_id where id in (admin_id, emp1_id);
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (admin_id, 'admin'), (emp1_id, 'employee'), (cli1_id, 'client'), (cli2_id, 'client')) x(u, k)
  join public.roles r on r.key = x.k;

  insert into public.customers (organization_id, first_name, last_name, name) values (org_id, 'Portal', 'Customer', 'x') returning id into cust1;
  insert into public.projects (customer_id, code, name) values (cust1, 'CP-P1', 'Kitchen CP') returning id into proj1;
  insert into public.projects (customer_id, code, name) values (cust1, 'CP-P2', 'Wardrobe CP') returning id into proj2;
  update public.projects set status = 'designing' where id in (proj1, proj2);
  insert into public.project_members (project_id, user_id, member_role) values (proj1, emp1_id, 'designer');
  insert into public.client_shares (project_id, client_id) values (proj1, cli1_id), (proj2, cli2_id);

  insert into public.rooms (project_id, name, ceiling_height_mm) values (proj1, 'Kitchen', 2600) returning id into room1;
  insert into public.walls (room_id, sequence, start_x_mm, start_y_mm, end_x_mm, end_y_mm) values
    (room1, 0, 0, 0, 4000, 0), (room1, 1, 4000, 0, 4000, 3000), (room1, 2, 4000, 3000, 0, 3000), (room1, 3, 0, 3000, 0, 0);
  insert into public.rooms (project_id, name, ceiling_height_mm) values (proj2, 'Bedroom', 2500) returning id into room2;
  insert into public.manufacturing_snapshots (project_id, project_version, input_hash, calculation_version, engine_version, status, settings, result, created_by)
    values (proj1, 1, 'hash-client-portal', 1, 1, 'ready', '{}', '{}', admin_id) returning id into snap_ok;

  items := jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'position', 0, 'description', 'Cabinets', 'category', 'boards',
    'quantity', '1', 'unit', 'pcs', 'unit_price', '100.00', 'total_price', '100.00', 'source_reference', null, 'unit_cost', '40', 'cost_total', '40.00'));
  header := jsonb_build_object('currency', 'EUR', 'subtotal', '100.00', 'discount_type', 'none', 'discount_value', '0', 'discount', '0',
    'tax_rate', null, 'tax_amount', '0', 'total_amount', '100.00', 'pricing_complete', true, 'valid_until', (current_date + 30)::text);

  -- ================================================================ admin: quotation shared with the client
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  q1 := public.create_quotation(proj1, header, items, '{"cost_total":"40.00","internal_notes":"secret"}');
  update public.quotations set status = 'sent' where id = q1;
  update public.quotations set shared_with_client = true where id = q1;

  -- invitations: admin creates one for the role-less account
  insert into public.project_invitations (project_id, email, token_hash, expires_at, created_by)
  values (proj1, 'CP-NEW@test.invalid', encode(sha256(convert_to(token, 'UTF8')), 'hex'), now() + interval '7 days', admin_id)
  returning id into inv1;
  checks := checks + 1;
  begin
    insert into public.project_invitations (project_id, email, token_hash, expires_at, created_by)
    values (proj1, 'x@test.invalid', repeat('a', 64), now() + interval '60 days', admin_id);
    failures := failures || 'invitation valid for more than 30 days accepted'::text;
  exception when check_violation then null; end;
  execute 'reset role';

  -- ================================================================ employee: publishes the design
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  rev1 := public.publish_design_review(proj1, q1, 'First proposal');
  checks := checks + 1;
  if (select status from public.projects where id = proj1) <> 'waiting_for_client_approval' then
    failures := failures || 'publishing did not move the project to waiting for client approval'::text;
  end if;
  checks := checks + 1;
  if (select jsonb_array_length(design_snapshot -> 'rooms') from public.design_reviews where id = rev1) <> 1
     or (select jsonb_array_length(design_snapshot -> 'rooms' -> 0 -> 'walls') from public.design_reviews where id = rev1) <> 4 then
    failures := failures || 'design snapshot does not contain the room and its walls'::text;
  end if;
  checks := checks + 1;
  begin
    perform public.publish_design_review(proj2, null, null);
    failures := failures || 'employee published a project they are not a member of'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    insert into public.design_reviews (project_id, review_number, project_version_id, design_snapshot, design_hash)
    select proj1, 99, id, '{}', md5('x') from public.project_versions where project_id = proj1 limit 1;
    failures := failures || 'design review inserted directly (bypassing the RPC)'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ================================================================ client 1
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  checks := checks + 1;
  select count(*) into n from public.projects where id in (proj1, proj2);
  if n <> 1 then failures := failures || format('client sees %s projects (expected 1)', n); end if;
  checks := checks + 1;
  select count(*) into n from public.rooms;
  if n <> 0 then failures := failures || 'client reads live rooms'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.walls;
  if n <> 0 then failures := failures || 'client reads live walls'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.furniture_items;
  if n <> 0 then failures := failures || 'client reads live furniture'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.project_versions where project_id = proj1;
  if n <> 1 then failures := failures || format('client sees %s project versions (expected only the published one)', n); end if;
  checks := checks + 1;
  select count(*) into n from public.design_reviews;
  if n <> 1 then failures := failures || format('client sees %s design reviews (expected 1)', n); end if;
  checks := checks + 1;
  select count(*) into n from public.quotation_internals;
  if n <> 0 then failures := failures || 'client reads quotation internals'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.manufacturing_snapshots;
  if n <> 0 then failures := failures || 'client reads manufacturing snapshots'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.project_invitations;
  if n <> 0 then failures := failures || 'client reads invitations'::text; end if;
  checks := checks + 1;
  begin
    perform public.publish_design_review(proj1, null, null);
    failures := failures || 'client published a design'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    update public.rooms set name = 'hacked' where id = room1;
    get diagnostics n = row_count;
    if n > 0 then failures := failures || 'client changed room geometry'::text; end if;
  exception when insufficient_privilege then null; end;

  -- notifications: published review reached the client; only own rows; only read state may change
  checks := checks + 1;
  select id into notif from public.notifications where type = 'design_review_published' and project_id = proj1;
  if notif is null then failures := failures || 'client got no notification for the published design'::text; end if;
  checks := checks + 1;
  begin
    update public.notifications set title = 'x' where id = notif;
    failures := failures || 'notification title changed'::text;
  exception when insufficient_privilege then null; end;
  update public.notifications set read_at = now() where id = notif;
  checks := checks + 1;
  if (select read_at from public.notifications where id = notif) is null then failures := failures || 'mark as read failed'::text; end if;
  checks := checks + 1;
  begin
    insert into public.notifications (user_id, type, title) values (cli1_id, 'x', 'x');
    failures := failures || 'client inserted a notification'::text;
  exception when insufficient_privilege then null; end;

  -- quotation: viewed + comment
  perform public.mark_quotation_viewed(q1);
  checks := checks + 1;
  if (select status from public.quotations where id = q1) <> 'viewed' then failures := failures || 'quotation not marked viewed'::text; end if;
  perform public.respond_to_quotation(q1, 'comment', 'Can the handles be black?');

  -- change request with a forged status/response
  insert into public.change_requests (project_id, category, title, description, status, response, created_by)
  values (proj1, 'colors', 'Darker fronts', 'Please use anthracite fronts.', 'resolved', 'forged', cli1_id) returning id into cr1;
  checks := checks + 1;
  select status = 'submitted' and response is null and design_review_id = rev1 into ok from public.change_requests where id = cr1;
  if not ok then failures := failures || 'change request status/response/version not enforced on insert'::text; end if;
  checks := checks + 1;
  begin
    update public.change_requests set response = 'self answer' where id = cr1;
    failures := failures || 'client answered own change request'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    insert into public.change_requests (project_id, category, title, description, created_by)
    values (proj2, 'other', 'x', 'x', cli1_id);
    failures := failures || 'client created a change request on another customer''s project'::text;
  exception when insufficient_privilege then null; end;

  -- design decision
  appr := public.decide_design_review(rev1, 'approved', 'Looks great');
  checks := checks + 1;
  select a.project_version_id = r.project_version_id and a.quotation_id = q1 and a.client_id = cli1_id and a.recorded_by = cli1_id
    into ok from public.design_approvals a join public.design_reviews r on r.id = a.design_review_id where a.id = appr;
  if not coalesce(ok, false) then failures := failures || 'approval does not reference the exact version/quotation/client'::text; end if;
  checks := checks + 1;
  if (select status from public.projects where id = proj1) <> 'approved' then failures := failures || 'approval did not approve the project'::text; end if;
  checks := checks + 1;
  begin
    perform public.decide_design_review(rev1, 'rejected', 'changed my mind');
    failures := failures || 'second decision on the same version accepted'::text;
  exception when object_not_in_prerequisite_state then null; end;
  checks := checks + 1;
  begin
    update public.design_approvals set decision = 'rejected' where id = appr;
    get diagnostics n = row_count;
    if n > 0 then failures := failures || 'approval history edited'::text; end if;
  exception when insufficient_privilege then null; end;

  -- quotation acceptance does not start production
  perform public.respond_to_quotation(q1, 'accepted', null);
  checks := checks + 1;
  if (select status from public.quotations where id = q1) <> 'accepted' then failures := failures || 'quotation acceptance failed'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.production_orders where project_id = proj1;
  if n <> 0 then failures := failures || 'accepting started production'::text; end if;

  checks := checks + 1;
  select count(*) into n from public.project_timeline(proj1);
  if n < 5 then failures := failures || format('client timeline has %s events (expected ≥ 5)', n); end if;
  execute 'reset role';

  -- ================================================================ client 2: isolation
  perform set_config('request.jwt.claims', json_build_object('sub', cli2_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  select count(*) into n from public.design_reviews where project_id = proj1;
  if n <> 0 then failures := failures || 'other client sees the design reviews'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.change_requests where project_id = proj1;
  if n <> 0 then failures := failures || 'other client sees change requests'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.notifications where user_id = cli1_id;
  if n <> 0 then failures := failures || 'other client sees notifications of client 1'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.quotations where id = q1;
  if n <> 0 then failures := failures || 'other client sees the quotation'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.project_timeline(proj1);
  if n <> 0 then failures := failures || 'other client reads the timeline'::text; end if;
  checks := checks + 1;
  begin
    perform public.decide_design_review(rev1, 'approved', null);
    failures := failures || 'other client decided on the design'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    perform public.respond_to_quotation(q1, 'rejected', 'x');
    failures := failures || 'other client responded to the quotation'::text;
  exception when no_data_found then null; end;
  checks := checks + 1;
  begin
    perform public.accept_project_invitation(token);
    failures := failures || 'invitation accepted by an account with another email'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ================================================================ employee: responds, design changes after approval
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.change_requests set status = 'waiting_for_client', response = 'Which anthracite shade?' where id = cr1;
  checks := checks + 1;
  if (select responded_by from public.change_requests where id = cr1) is distinct from emp1_id then
    failures := failures || 'responded_by not stamped'::text;
  end if;
  checks := checks + 1;
  begin
    update public.change_requests set description = 'rewritten' where id = cr1;
    failures := failures || 'employee rewrote the client request'::text;
  exception when check_violation then null; end;
  checks := checks + 1;
  select approval_current into ok from public.project_design_state(proj1);
  if not ok then failures := failures || 'approval not current right after approval'::text; end if;

  update public.walls set end_x_mm = 4200 where room_id = room1 and sequence = 0;
  update public.walls set start_x_mm = 4200, end_x_mm = 4200 where room_id = room1 and sequence = 1;
  update public.walls set start_x_mm = 4200 where room_id = room1 and sequence = 2;
  checks := checks + 1;
  select approval_current, design_changed into ok, txt from public.project_design_state(proj1);
  if ok or txt <> 'true' then failures := failures || 'design change after approval not detected'::text; end if;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    insert into public.production_orders (project_id, manufacturing_snapshot_id, quotation_id, created_by) values (proj1, snap_ok, q1, admin_id);
    failures := failures || 'production order created from a design that changed after approval'::text;
  exception when check_violation then
    if sqlerrm not like '%changed after the client approved%' then
      failures := failures || format('production order blocked for another reason: %s', sqlerrm);
    end if;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  rev2 := public.publish_design_review(proj1, null, 'Wider kitchen');
  rev3 := public.publish_design_review(proj1, null, 'Wider kitchen, corrected');
  checks := checks + 1;
  if (select status from public.design_reviews where id = rev2) <> 'superseded'
     or (select status from public.design_reviews where id = rev1) <> 'approved'
     or (select count(*) from public.design_approvals where project_id = proj1) <> 1 then
    failures := failures || 'republishing did not supersede / preserve history'::text;
  end if;
  checks := checks + 1;
  if (select status from public.projects where id = proj1) <> 'waiting_for_client_approval' then
    failures := failures || 'new version did not require a new approval'::text;
  end if;
  -- recorded on behalf of the client
  perform public.decide_design_review(rev3, 'changes_requested', 'Phone call: move the oven', cli1_id);
  checks := checks + 1;
  select client_id = cli1_id and recorded_by = emp1_id into ok from public.design_approvals where design_review_id = rev3;
  if not coalesce(ok, false) then failures := failures || 'decision on behalf not attributed correctly'::text; end if;
  execute 'reset role';

  -- ================================================================ client 1: reply and cancel
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.change_requests set client_reply = 'RAL 7016', status = 'under_review' where id = cr1;
  checks := checks + 1;
  if (select status from public.change_requests where id = cr1) <> 'under_review' then failures := failures || 'client reply failed'::text; end if;
  checks := checks + 1;
  begin
    update public.change_requests set status = 'resolved' where id = cr1;
    failures := failures || 'client resolved own request'::text;
  exception when insufficient_privilege then null; end;
  update public.change_requests set status = 'cancelled' where id = cr1;
  checks := checks + 1;
  if (select status from public.change_requests where id = cr1) <> 'cancelled' then failures := failures || 'client cancel failed'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.notifications where type = 'change_request_updated';
  if n < 1 then failures := failures || 'client not notified about the response'::text; end if;
  execute 'reset role';

  -- ================================================================ invitations
  perform set_config('request.jwt.claims', json_build_object('sub', emp1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    perform public.accept_project_invitation(token);
    failures := failures || 'staff accepted a client invitation'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', new_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    perform public.accept_project_invitation('wrong-token-wrong-token-wrong');
    failures := failures || 'unknown token accepted'::text;
  exception when no_data_found then null; end;
  checks := checks + 1;
  if public.accept_project_invitation(token) <> proj1 then failures := failures || 'invitation acceptance returned the wrong project'::text; end if;
  checks := checks + 1;
  select count(*) into n from public.projects where id = proj1;
  if n <> 1 then failures := failures || 'accepted invitation did not grant access'::text; end if;
  checks := checks + 1;
  begin
    perform public.accept_project_invitation(token);
    failures := failures || 'invitation used twice'::text;
  exception when invalid_parameter_value then null; end;
  execute 'reset role';

  -- expired and revoked invitations (owner inserts an expired one directly)
  insert into public.project_invitations (project_id, email, token_hash, expires_at, created_at, created_by)
  values (proj2, 'cp-new@test.invalid', encode(sha256(convert_to(token || 'x', 'UTF8')), 'hex'), now() - interval '1 day', now() - interval '2 days', admin_id);
  insert into public.project_invitations (project_id, email, token_hash, expires_at, revoked_at, created_by)
  values (proj2, 'cp-new@test.invalid', encode(sha256(convert_to(token || 'y', 'UTF8')), 'hex'), now() + interval '1 day', now(), admin_id);
  perform set_config('request.jwt.claims', json_build_object('sub', new_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  begin
    perform public.accept_project_invitation(token || 'x');
    failures := failures || 'expired invitation accepted'::text;
  exception when invalid_parameter_value then null; end;
  checks := checks + 1;
  begin
    perform public.accept_project_invitation(token || 'y');
    failures := failures || 'revoked invitation accepted'::text;
  exception when invalid_parameter_value then null; end;
  execute 'reset role';

  -- revoked share: access disappears
  update public.client_shares set revoked_at = now() where project_id = proj1 and client_id = cli1_id;
  perform set_config('request.jwt.claims', json_build_object('sub', cli1_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  checks := checks + 1;
  select count(*) into n from public.design_reviews where project_id = proj1;
  if n <> 0 then failures := failures || 'revoked client still sees the design'::text; end if;
  execute 'reset role';

  -- ---------------------------------------------------------------- anonymous
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  checks := checks + 1;
  begin
    select count(*) into n from public.design_reviews;
    failures := failures || 'anon can query design reviews'::text;
  exception when insufficient_privilege then null; end;
  checks := checks + 1;
  begin
    perform public.accept_project_invitation(token);
    failures := failures || 'anon can call accept_project_invitation'::text;
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ---------------------------------------------------------------- report (always rolls back)
  if cardinality(failures) = 0 then
    raise exception 'CLIENT PORTAL TEST PASSED (% checks)', checks;
  else
    raise exception 'CLIENT PORTAL TEST FAILED (% of % checks): %', cardinality(failures), checks, array_to_string(failures, ' | ');
  end if;
end;
$$;
