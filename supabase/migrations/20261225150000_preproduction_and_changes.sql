-- Pre-production check, client payments and change after approval. Additive: two tables, one start gate, and
-- "superseded" design reviews are ignored when picking the latest one (so a withdrawn change falls back to the approval).

-- ---------------------------------------------------------------------------------------------------- payments

create table if not exists public.project_payments (
  project_id uuid not null references public.projects (id) on delete cascade,
  kind       text not null check (kind in ('deposit', 'before_installation', 'after_delivery')),
  percent    numeric(5, 2) not null check (percent between 0 and 100),
  -- Null = derived from the current total and the percentage.
  amount     numeric(12, 2) check (amount >= 0),
  due_date   date,
  paid_date  date,
  method     text check (method in ('cash', 'bank', 'card', 'other')),
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (project_id, kind),
  constraint project_payments_paid check (paid_date is null or (coalesce(amount, 0) > 0 and method is not null))
);
create index if not exists project_payments_updated_by_idx on public.project_payments (updated_by);

alter table public.project_payments enable row level security;
revoke all on public.project_payments from anon;

-- Money is admin data, like quotations. Other staff only learn whether the deposit is in (function below).
create policy "project_payments: admins select" on public.project_payments
  for select to authenticated using ((select private.is_admin()));
create policy "project_payments: admins insert" on public.project_payments
  for insert to authenticated with check ((select private.is_admin()));
create policy "project_payments: admins update" on public.project_payments
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "project_payments: admins delete" on public.project_payments
  for delete to authenticated using ((select private.is_admin()));

create or replace trigger set_updated_at before update on public.project_payments
  for each row execute function private.set_updated_at();
create or replace trigger audit_row after insert or update or delete on public.project_payments
  for each row execute function private.audit_row();

-- ------------------------------------------------------------------------------------------ pre-production checks

-- Only the manual checks are stored; client approval and the deposit are derived from their own tables.
create table if not exists public.preproduction_checks (
  project_id   uuid not null references public.projects (id) on delete cascade,
  item         text not null check (item in ('measured', 'appliances', 'installer_plan', 'materials', 'override')),
  done_at      timestamptz,
  done_by      uuid references public.profiles (id) on delete set null,
  -- Internal (never returned to clients). For "override": the admin's written reason.
  note         text check (char_length(note) <= 1000),
  requested_at timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (project_id, item),
  constraint preproduction_override_reason check (item <> 'override' or (done_at is not null and coalesce(btrim(note), '') <> ''))
);
create index if not exists preproduction_checks_done_by_idx on public.preproduction_checks (done_by);

alter table public.preproduction_checks enable row level security;
revoke all on public.preproduction_checks from anon;

create policy "preproduction_checks: staff select" on public.preproduction_checks
  for select to authenticated using (private.can_view_project_internal(project_id));
create policy "preproduction_checks: editors insert" on public.preproduction_checks
  for insert to authenticated
  with check (private.can_edit_project(project_id) and (item <> 'override' or (select private.is_admin())));
create policy "preproduction_checks: editors update" on public.preproduction_checks
  for update to authenticated
  using (private.can_edit_project(project_id) and (item <> 'override' or (select private.is_admin())))
  with check (private.can_edit_project(project_id) and (item <> 'override' or (select private.is_admin())));
create policy "preproduction_checks: editors delete" on public.preproduction_checks
  for delete to authenticated
  using (private.can_edit_project(project_id) and (item <> 'override' or (select private.is_admin())));

-- Who and when are recorded by the database, never taken from the caller.
create or replace function private.preproduction_check_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.done_at is null then
    new.done_by := null;
  elsif tg_op = 'INSERT' or new.item = 'override' or old.done_at is null or new.note is distinct from old.note then
    new.done_at := now();
    new.done_by := (select auth.uid());
  else
    new.done_at := old.done_at;
    new.done_by := old.done_by;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.preproduction_check_stamp() from public, anon, authenticated;
create or replace trigger preproduction_check_stamp before insert or update on public.preproduction_checks
  for each row execute function private.preproduction_check_stamp();
create or replace trigger audit_row after insert or update or delete on public.preproduction_checks
  for each row execute function private.audit_row();

-- ------------------------------------------------------------------------------- superseded reviews are not "latest"

create or replace function public.project_design_state(p_project_id uuid)
returns table (current_hash text, latest_review_id uuid, latest_review_number integer, latest_status text, latest_hash text,
               design_changed boolean, approval_current boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with cur as (select private.project_design_hash(p_project_id) as h),
  latest as (
    select r.id, r.review_number, r.status, r.design_hash from public.design_reviews r
    where r.project_id = p_project_id and r.status <> 'superseded' order by r.review_number desc limit 1
  )
  select cur.h, latest.id, latest.review_number, latest.status, latest.design_hash,
         latest.design_hash is not null and latest.design_hash <> cur.h,
         coalesce(latest.status = 'approved' and latest.design_hash = cur.h, false)
  from cur left join latest on true
  where private.can_view_project_internal(p_project_id);
$$;

create or replace function private.production_requires_current_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest record;
begin
  select r.status, r.design_hash into latest from public.design_reviews r
  where r.project_id = new.project_id and r.status <> 'superseded' order by r.review_number desc limit 1;
  if found then
    if latest.status <> 'approved' then
      raise exception 'The latest design version has not been approved by the client' using errcode = 'check_violation';
    end if;
    if latest.design_hash <> private.project_design_hash(new.project_id) then
      raise exception 'The design changed after the client approved it; publish a new version for approval' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

-- ------------------------------------------------------------------------------------------------ start gate

-- Leaving "design approved" starts production: a pending design change always blocks; the checklist and the deposit
-- block unless an admin recorded an override with a reason.
create or replace function private.production_start_gate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest record;
  approved boolean;
begin
  if old.status <> 'design_approved' or new.status in ('design_approved', 'cancelled') then
    return new;
  end if;
  select r.status, r.design_hash, r.decided_at into latest from public.design_reviews r
  where r.project_id = new.project_id and r.status <> 'superseded' order by r.review_number desc limit 1;
  approved := found;
  if approved and (latest.status <> 'approved' or latest.design_hash <> private.project_design_hash(new.project_id)) then
    raise exception 'A design change is waiting for the client''s approval' using errcode = 'check_violation';
  end if;
  -- An override only counts for the approval it was written after.
  if exists (select 1 from public.preproduction_checks c
             where c.project_id = new.project_id and c.item = 'override'
               and (not approved or c.done_at >= latest.decided_at)) then
    return new;
  end if;
  if not approved
     or (select count(*) from public.preproduction_checks c
         where c.project_id = new.project_id and c.done_at is not null
           and c.item in ('measured', 'appliances', 'installer_plan', 'materials')) < 4
     or not exists (select 1 from public.project_payments p
                    where p.project_id = new.project_id and p.kind = 'deposit' and p.paid_date is not null) then
    raise exception 'The pre-production check is not complete' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.production_start_gate() from public, anon, authenticated;
create or replace trigger production_start_gate before update of status on public.production_orders
  for each row execute function private.production_start_gate();

-- ------------------------------------------------------------------------------------------- change after approval

-- The live design in the same shape as design_reviews.design_snapshot (staff only), to compare with the approved one.
create or replace function public.project_design_current(p_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.project_design_snapshot(p_project_id) where private.can_view_project_internal(p_project_id);
$$;
revoke all on function public.project_design_current(uuid) from public, anon;
grant execute on function public.project_design_current(uuid) to authenticated;

-- "Go back to version N": writes the approved design back and withdraws the newer reviews. Room measurements,
-- openings, obstacles, placed cabinets and countertops return to the approved state; unplaced cabinets are kept.
create or replace function public.restore_approved_design(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rev public.design_reviews%rowtype;
  snap jsonb;
begin
  select * into rev from public.design_reviews where id = p_review_id;
  if not found or not private.can_edit_project(rev.project_id) then
    raise exception 'You cannot change this project' using errcode = '42501';
  end if;
  perform 1 from public.projects p
  where p.id = rev.project_id and p.deleted_at is null and p.status in ('designing', 'waiting_for_client_approval', 'approved')
  for update;
  if not found then
    raise exception 'The project is archived or past the design stage' using errcode = '22023';
  end if;
  if rev.status <> 'approved' or exists (
    select 1 from public.design_reviews r
    where r.project_id = rev.project_id and r.status = 'approved' and r.review_number > rev.review_number
  ) then
    raise exception 'Only the latest approved version can be restored' using errcode = '22023';
  end if;
  snap := rev.design_snapshot;

  -- Rooms archived before the approval were never part of it: their contents are left alone.
  delete from public.furniture_items f
  where f.project_id = rev.project_id and f.position_x_mm is not null
    and f.room_id in (select r.id from public.rooms r where r.project_id = rev.project_id and (r.deleted_at is null
      or r.id::text in (select x -> 'room' ->> 'id' from jsonb_array_elements(snap -> 'rooms') x)))
    and f.id::text not in (select c ->> 'id' from jsonb_array_elements(snap -> 'rooms') x, jsonb_array_elements(x -> 'furniture') c);
  delete from public.countertops t
  where t.project_id = rev.project_id
    and t.room_id in (select r.id from public.rooms r where r.project_id = rev.project_id and (r.deleted_at is null
      or r.id::text in (select x -> 'room' ->> 'id' from jsonb_array_elements(snap -> 'rooms') x)))
    and t.id::text not in (select c ->> 'id' from jsonb_array_elements(snap -> 'rooms') x, jsonb_array_elements(x -> 'countertops') c);

  update public.rooms r set deleted_at = now()
  where r.project_id = rev.project_id and r.deleted_at is null
    and r.id::text not in (select x -> 'room' ->> 'id' from jsonb_array_elements(snap -> 'rooms') x);
  update public.rooms r set deleted_at = null, sort_order = x.n, name = x.room -> 'room' ->> 'name',
         room_type = x.room -> 'room' ->> 'room_type', ceiling_height_mm = (x.room -> 'room' ->> 'ceiling_height_mm')::integer,
         material_defaults = coalesce(x.room -> 'room' -> 'material_defaults', '{}'::jsonb)
  from jsonb_array_elements(snap -> 'rooms') with ordinality x(room, n)
  where r.id = (x.room -> 'room' ->> 'id')::uuid and r.project_id = rev.project_id;

  delete from public.walls w
  using jsonb_array_elements(snap -> 'rooms') x
  where w.room_id = (x -> 'room' ->> 'id')::uuid
    and w.id::text not in (select e ->> 'id' from jsonb_array_elements(x -> 'walls') e);
  insert into public.walls (id, room_id, sequence, name, start_x_mm, start_y_mm, end_x_mm, end_y_mm, thickness_mm, height_mm)
  select e.id, (x -> 'room' ->> 'id')::uuid, e.sequence, e.name, e.start_x_mm, e.start_y_mm, e.end_x_mm, e.end_y_mm, e.thickness_mm, e.height_mm
  from jsonb_array_elements(snap -> 'rooms') x, jsonb_populate_recordset(null::public.walls, x -> 'walls') e
  on conflict (id) do update set sequence = excluded.sequence, name = excluded.name, start_x_mm = excluded.start_x_mm,
    start_y_mm = excluded.start_y_mm, end_x_mm = excluded.end_x_mm, end_y_mm = excluded.end_y_mm,
    thickness_mm = excluded.thickness_mm, height_mm = excluded.height_mm;

  delete from public.room_openings o
  using public.walls w, jsonb_array_elements(snap -> 'rooms') x
  where o.wall_id = w.id and w.room_id = (x -> 'room' ->> 'id')::uuid
    and (o.id::text, o.wall_id::text) not in (select e ->> 'id', e ->> 'wall_id' from jsonb_array_elements(x -> 'openings') e);
  insert into public.room_openings (id, wall_id, opening_type, offset_mm, width_mm, height_mm, sill_height_mm, swing, properties)
  select e.id, e.wall_id, e.opening_type, e.offset_mm, e.width_mm, e.height_mm, e.sill_height_mm, e.swing, e.properties
  from jsonb_array_elements(snap -> 'rooms') x, jsonb_populate_recordset(null::public.room_openings, x -> 'openings') e
  on conflict (id) do update set opening_type = excluded.opening_type, offset_mm = excluded.offset_mm,
    width_mm = excluded.width_mm, height_mm = excluded.height_mm, sill_height_mm = excluded.sill_height_mm,
    swing = excluded.swing, properties = excluded.properties;

  delete from public.room_obstacles o
  using jsonb_array_elements(snap -> 'rooms') x
  where o.room_id = (x -> 'room' ->> 'id')::uuid
    and o.id::text not in (select e ->> 'id' from jsonb_array_elements(x -> 'obstacles') e);
  insert into public.room_obstacles (id, room_id, wall_id, obstacle_type, label, x_mm, y_mm, z_mm, width_mm, depth_mm, height_mm, rotation_deg)
  select e.id, (x -> 'room' ->> 'id')::uuid, e.wall_id, e.obstacle_type, e.label, e.x_mm, e.y_mm, e.z_mm, e.width_mm, e.depth_mm, e.height_mm, e.rotation_deg
  from jsonb_array_elements(snap -> 'rooms') x, jsonb_populate_recordset(null::public.room_obstacles, x -> 'obstacles') e
  on conflict (id) do update set wall_id = excluded.wall_id, obstacle_type = excluded.obstacle_type, label = excluded.label,
    x_mm = excluded.x_mm, y_mm = excluded.y_mm, z_mm = excluded.z_mm, width_mm = excluded.width_mm, depth_mm = excluded.depth_mm,
    height_mm = excluded.height_mm, rotation_deg = excluded.rotation_deg;

  -- sort_order follows the snapshot order, so the rebuilt snapshot (and its hash) is identical to the approved one.
  insert into public.furniture_items (id, project_id, room_id, name, category, cabinet_type, width_mm, height_mm, depth_mm,
    config, engine_version, position_x_mm, position_y_mm, elevation_mm, rotation_deg, allow_overlap, sort_order)
  select e.id, rev.project_id, e.room_id, e.name, e.category, e.cabinet_type, e.width_mm, e.height_mm, e.depth_mm,
    e.config, e.engine_version, e.position_x_mm, e.position_y_mm, e.elevation_mm, e.rotation_deg, e.allow_overlap, c.n
  from jsonb_array_elements(snap -> 'rooms') x, jsonb_array_elements(x -> 'furniture') with ordinality c(item, n),
       jsonb_populate_record(null::public.furniture_items, c.item) e
  on conflict (id) do update set room_id = excluded.room_id, name = excluded.name, category = excluded.category,
    cabinet_type = excluded.cabinet_type, width_mm = excluded.width_mm, height_mm = excluded.height_mm, depth_mm = excluded.depth_mm,
    config = excluded.config, engine_version = excluded.engine_version, position_x_mm = excluded.position_x_mm,
    position_y_mm = excluded.position_y_mm, elevation_mm = excluded.elevation_mm, rotation_deg = excluded.rotation_deg,
    allow_overlap = excluded.allow_overlap, sort_order = excluded.sort_order
  where public.furniture_items.project_id = rev.project_id;

  insert into public.countertops (id, project_id, room_id, name, position_x_mm, position_y_mm, elevation_mm, rotation_deg,
    length_mm, depth_mm, thickness_mm, overhang_front_mm, overhang_back_mm, overhang_left_mm, overhang_right_mm,
    material_id, cabinet_ids, sort_order)
  select e.id, rev.project_id, (x -> 'room' ->> 'id')::uuid, e.name, e.position_x_mm, e.position_y_mm, e.elevation_mm,
    e.rotation_deg, e.length_mm, e.depth_mm, e.thickness_mm, e.overhang_front_mm, e.overhang_back_mm, e.overhang_left_mm,
    e.overhang_right_mm, e.material_id, e.cabinet_ids, c.n
  from jsonb_array_elements(snap -> 'rooms') x, jsonb_array_elements(x -> 'countertops') with ordinality c(item, n),
       jsonb_populate_record(null::public.countertops, c.item) e
  on conflict (id) do update set room_id = excluded.room_id, name = excluded.name, position_x_mm = excluded.position_x_mm,
    position_y_mm = excluded.position_y_mm, elevation_mm = excluded.elevation_mm, rotation_deg = excluded.rotation_deg,
    length_mm = excluded.length_mm, depth_mm = excluded.depth_mm, thickness_mm = excluded.thickness_mm,
    overhang_front_mm = excluded.overhang_front_mm, overhang_back_mm = excluded.overhang_back_mm,
    overhang_left_mm = excluded.overhang_left_mm, overhang_right_mm = excluded.overhang_right_mm,
    material_id = excluded.material_id, cabinet_ids = excluded.cabinet_ids, sort_order = excluded.sort_order
  where public.countertops.project_id = rev.project_id;

  update public.design_reviews set status = 'superseded', decided_at = coalesce(decided_at, now())
  where project_id = rev.project_id and review_number > rev.review_number and status <> 'superseded';
  update public.projects set status = 'approved' where id = rev.project_id and status = 'waiting_for_client_approval';
  -- 'designing' cannot jump to 'approved' directly; walk the workflow.
  update public.projects set status = 'waiting_for_client_approval' where id = rev.project_id and status = 'designing';
  update public.projects set status = 'approved' where id = rev.project_id and status = 'waiting_for_client_approval';
end;
$$;
revoke all on function public.restore_approved_design(uuid) from public, anon;
grant execute on function public.restore_approved_design(uuid) to authenticated;

-- ------------------------------------------------------------------------------------------------ portal

-- "Ask the client": a portal notification plus the date it was asked.
create or replace function public.request_from_client(p_project_id uuid, p_item text, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_edit_project(p_project_id) then
    raise exception 'You cannot change this project' using errcode = '42501';
  end if;
  if p_item not in ('measured', 'appliances', 'installer_plan', 'materials')
     or coalesce(btrim(p_message), '') = '' or char_length(p_message) > 1000 then
    raise exception 'Unknown check or empty message' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.client_shares cs where cs.project_id = p_project_id and cs.revoked_at is null
      and (cs.expires_at is null or cs.expires_at > now())
  ) then
    raise exception 'The project is not shared with a client' using errcode = '22023';
  end if;
  insert into public.preproduction_checks (project_id, item, requested_at) values (p_project_id, p_item, now())
  on conflict (project_id, item) do update set requested_at = now();
  perform private.notify_project_clients(p_project_id, 'preproduction_request', 'Na duhet një informacion nga ju', btrim(p_message));
end;
$$;
revoke all on function public.request_from_client(uuid, text, text) from public, anon;
grant execute on function public.request_from_client(uuid, text, text) to authenticated;

-- The date the deposit was paid (null = not paid), without any amount.
create or replace function public.project_deposit_paid_on(p_project_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select p.paid_date from public.project_payments p
  where p.project_id = p_project_id and p.kind = 'deposit' and private.can_view_project_internal(p_project_id);
$$;
revoke all on function public.project_deposit_paid_on(uuid) from public, anon;
grant execute on function public.project_deposit_paid_on(uuid) to authenticated;

-- The client-visible part of the payment plan; nothing internal.
create or replace function public.portal_project_payments(p_project_id uuid)
returns table (kind text, percent numeric, amount numeric, due_date date, paid_date date)
language sql
stable
security definer
set search_path = ''
as $$
  select p.kind, p.percent, p.amount, p.due_date, p.paid_date from public.project_payments p
  where p.project_id = p_project_id and private.has_client_share(p_project_id);
$$;
revoke all on function public.portal_project_payments(uuid) from public, anon;
grant execute on function public.portal_project_payments(uuid) to authenticated;
