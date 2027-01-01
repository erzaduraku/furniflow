-- Saved kitchen components: staff of a firm add, read and delete their own; other firms, clients and visitors do not.
-- Run the whole file as one statement (`npx supabase db query --linked -f supabase/tests/kitchen_components_test.sql`,
-- the SQL editor or MCP execute_sql). It ALWAYS raises an exception at the end so the transaction rolls back; the final
-- error message is the report.

do $$
declare
  org_a uuid; org_b uuid;
  emp_a uuid := gen_random_uuid();
  col_a uuid := gen_random_uuid();
  emp_b uuid := gen_random_uuid();
  -- Still belongs to firm A, but is no longer staff.
  cli   uuid := gen_random_uuid();
  item  uuid;
  who   uuid;
  n int;
  denied boolean;
  bad jsonb;
  checks int := 0;
  failures text[] := '{}';
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', e, '{}', now(), now(), now()
  from (values (emp_a, 'kc-a@test.invalid'), (col_a, 'kc-a2@test.invalid'), (emp_b, 'kc-b@test.invalid'), (cli, 'kc-c@test.invalid')) x(u, e);
  insert into public.organizations (name) values ('Components A') returning id into org_a;
  insert into public.organizations (name) values ('Components B') returning id into org_b;
  update public.profiles set organization_id = org_a where id in (emp_a, col_a, cli);
  update public.profiles set organization_id = org_b where id = emp_b;
  insert into public.user_roles (user_id, role_id)
  select u, r.id from (values (emp_a, 'employee'), (col_a, 'employee'), (emp_b, 'employee'), (cli, 'client')) x(u, k)
  join public.roles r on r.key = x.k;

  -- staff add one; firm and author are filled in
  checks := checks + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', emp_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.kitchen_components (name, items) values ('Larja jonë', '[{}]') returning id into item;
  execute 'reset role';
  if not exists (select 1 from public.kitchen_components where id = item and organization_id = org_a and created_by = emp_a) then
    failures := failures || 'the firm or the author is wrong'::text;
  end if;

  -- the firm cannot be chosen by the browser
  checks := checks + 1;
  denied := false;
  execute 'set local role authenticated';
  begin
    insert into public.kitchen_components (organization_id, name, items) values (org_b, 'Tjetër', '[{}]');
  exception when insufficient_privilege then denied := true;
  end;
  execute 'reset role';
  if not denied then failures := failures || 'a component was added to another firm'::text; end if;

  -- a colleague sees it; another firm and somebody of the firm without a staff role neither see nor delete it
  foreach who in array array[col_a, emp_b, cli] loop
    checks := checks + 1;
    perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into n from public.kitchen_components where id = item;
    if who <> col_a then delete from public.kitchen_components where id = item; end if;
    execute 'reset role';
    if n <> (who = col_a)::int then failures := failures || format('%s sees %s rows', who, n); end if;
    if not exists (select 1 from public.kitchen_components where id = item) then failures := failures || format('%s deleted it', who); end if;
  end loop;

  -- without a staff role nobody adds, not even in the own firm
  checks := checks + 1;
  denied := false;
  execute 'set local role authenticated';
  begin
    insert into public.kitchen_components (name, items) values ('Klienti', '[{}]');
  exception when insufficient_privilege then denied := true;
  end;
  execute 'reset role';
  if not denied then failures := failures || 'somebody without a staff role added a component'::text; end if;

  -- a visitor has no access at all
  checks := checks + 1;
  denied := false;
  execute 'set local role anon';
  begin
    perform 1 from public.kitchen_components;
  exception when insufficient_privilege then denied := true;
  end;
  execute 'reset role';
  if not denied then failures := failures || 'anon reads the table'::text; end if;

  -- malformed items and a name used twice are refused
  foreach bad in array array['{}'::jsonb, '[]'::jsonb, 'null'::jsonb] loop
    checks := checks + 1;
    denied := false;
    begin
      insert into public.kitchen_components (organization_id, name, items) values (org_a, 'Gabim', bad);
    exception when check_violation then denied := true;
    end;
    if not denied then failures := failures || format('items %s were accepted', bad); end if;
  end loop;
  checks := checks + 1;
  denied := false;
  begin
    insert into public.kitchen_components (organization_id, name, items) values (org_a, 'larja JONË', '[{}]');
  exception when unique_violation then denied := true;
  end;
  if not denied then failures := failures || 'the same name was accepted twice'::text; end if;

  -- a colleague deletes it
  checks := checks + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', col_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  delete from public.kitchen_components where id = item;
  get diagnostics n = row_count;
  execute 'reset role';
  if n <> 1 then failures := failures || 'a colleague could not delete it'::text; end if;

  if array_length(failures, 1) is null then
    raise exception 'KITCHEN COMPONENTS: % checks passed (rolled back)', checks;
  end if;
  raise exception 'KITCHEN COMPONENTS: % of % failed: %', array_length(failures, 1), checks, array_to_string(failures, '; ');
end;
$$;
