-- Quotations and production management. Additive only: no existing table or row is changed.
--
-- Money: numeric columns (exact decimals), 2 decimals for customer amounts, 4 for internal unit costs; rounding is
-- Postgres `round(numeric, 2)` (half away from zero), the same rule as `lib/money/decimal.ts`.
-- Privacy: everything a client may ever see lives in `quotations` / `quotation_items`; internal costs, margins,
-- pricing configuration and private notes live in admin-only tables (`catalog_prices`, `workshop_settings`,
-- `quotation_internals`, `quotation_item_costs`, `quotation_events`).
-- History: quotation and production events are written by SECURITY DEFINER triggers (never by the app), and every
-- table is also covered by the generic `audit_logs` trigger.

-- =============================================================================================== pricing (admin-only)

create table if not exists public.workshop_settings (
  id                         uuid primary key default gen_random_uuid(),
  singleton                  boolean not null default true unique check (singleton),
  company_name               text check (char_length(company_name) <= 200),
  company_address            text check (char_length(company_address) <= 1000),
  company_email              text check (company_email is null or company_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  company_phone              text check (char_length(company_phone) <= 50),
  company_tax_id             text check (char_length(company_tax_id) <= 100),
  currency                   char(3) not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  -- Null = not configured. Quotation pricing reports a missing configuration instead of assuming a value.
  default_margin_pct         numeric(6, 2) check (default_margin_pct between 0 and 1000),
  default_tax_rate           numeric(5, 2) check (default_tax_rate between 0 and 100),
  labor_hourly_rate          numeric(12, 4) check (labor_hourly_rate >= 0),
  labor_minutes_per_part     numeric(8, 2) check (labor_minutes_per_part >= 0),
  labor_minutes_per_cabinet  numeric(8, 2) check (labor_minutes_per_cabinet >= 0),
  installation_per_cabinet   numeric(12, 4) check (installation_per_cabinet >= 0),
  installation_per_countertop numeric(12, 4) check (installation_per_countertop >= 0),
  transport_cost             numeric(12, 4) check (transport_cost >= 0),
  quotation_validity_days    integer not null default 30 check (quotation_validity_days between 1 and 365),
  quotation_terms            text check (char_length(quotation_terms) <= 10000),
  updated_by                 uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
insert into public.workshop_settings (singleton) values (true) on conflict (singleton) do nothing;

-- Supplier cost per purchase unit of a catalog material or hardware item.
create table if not exists public.catalog_prices (
  id          uuid primary key default gen_random_uuid(),
  material_id text references public.materials (id) on delete cascade,
  hardware_id text references public.hardware_items (id) on delete cascade,
  unit        text not null check (unit in ('sheet', 'm2', 'm', 'pcs', 'pair', 'set')),
  unit_cost   numeric(12, 4) not null check (unit_cost >= 0),
  currency    char(3) not null check (currency ~ '^[A-Z]{3}$'),
  supplier    text check (char_length(supplier) <= 200),
  updated_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint catalog_prices_one_item check (num_nonnulls(material_id, hardware_id) = 1),
  constraint catalog_prices_material_units check (material_id is null or unit in ('sheet', 'm2', 'm')),
  constraint catalog_prices_hardware_units check (hardware_id is null or unit in ('pcs', 'pair', 'set'))
);
create unique index if not exists catalog_prices_material_unit_key on public.catalog_prices (material_id, unit) where material_id is not null;
create unique index if not exists catalog_prices_hardware_unit_key on public.catalog_prices (hardware_id, unit) where hardware_id is not null;
create index if not exists catalog_prices_updated_by_idx on public.catalog_prices (updated_by);
create index if not exists workshop_settings_updated_by_idx on public.workshop_settings (updated_by);

-- =============================================================================================== quotations

create sequence if not exists public.quotation_number_seq;
grant usage on sequence public.quotation_number_seq to authenticated;

create table if not exists public.quotations (
  id                        uuid primary key default gen_random_uuid(),
  project_id                uuid not null references public.projects (id) on delete restrict,
  -- Always the project's customer (set by trigger).
  customer_id               uuid not null references public.customers (id) on delete restrict,
  quotation_number          text not null default ('Q' || to_char(now(), 'YY') || '-' || lpad(nextval('public.quotation_number_seq')::text, 4, '0'))
                            check (quotation_number ~ '^[A-Z0-9][A-Z0-9-]{1,31}$'),
  version_number            integer not null default 1 check (version_number > 0),
  previous_version_id       uuid references public.quotations (id) on delete restrict,
  status                    text not null default 'draft'
                            check (status in ('draft', 'pending_approval', 'sent', 'viewed', 'accepted', 'rejected', 'expired', 'cancelled')),
  currency                  char(3) not null check (currency ~ '^[A-Z]{3}$'),
  subtotal                  numeric(12, 2) not null default 0 check (subtotal >= 0),
  discount_type             text not null default 'none' check (discount_type in ('none', 'percent', 'amount')),
  discount_value            numeric(12, 2) not null default 0 check (discount_value >= 0),
  discount                  numeric(12, 2) not null default 0 check (discount >= 0),
  -- Null = no tax configured for this quotation.
  tax_rate                  numeric(5, 2) check (tax_rate between 0 and 100),
  tax_amount                numeric(12, 2) not null default 0 check (tax_amount >= 0),
  total_amount              numeric(12, 2) not null default 0 check (total_amount >= 0),
  -- False while any item has no price: such a quotation cannot leave the draft status.
  pricing_complete          boolean not null default false,
  valid_until               date,
  notes                     text check (char_length(notes) <= 5000),
  terms                     text check (char_length(terms) <= 10000),
  manufacturing_snapshot_id uuid references public.manufacturing_snapshots (id) on delete set null,
  source_project_version    integer,
  change_summary            jsonb check (change_summary is null or jsonb_typeof(change_summary) = 'object'),
  shared_with_client        boolean not null default false,
  status_changed_at         timestamptz,
  sent_at                   timestamptz,
  approved_by               uuid references public.profiles (id) on delete set null,
  approved_at               timestamptz,
  accepted_at               timestamptz,
  rejected_at               timestamptz,
  superseded_at             timestamptz,
  archived_at               timestamptz,
  created_by                uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint quotations_number_version_key unique (quotation_number, version_number),
  constraint quotations_discount_rule check (
    discount = case discount_type
      when 'none' then 0
      when 'percent' then round(subtotal * discount_value / 100, 2)
      else discount_value end
    and (discount_type <> 'percent' or discount_value <= 100)
    and discount <= subtotal),
  constraint quotations_tax_rule check (tax_amount = case when tax_rate is null then 0 else round((subtotal - discount) * tax_rate / 100, 2) end),
  constraint quotations_total_rule check (total_amount = subtotal - discount + tax_amount),
  constraint quotations_share_status check (not shared_with_client or status not in ('draft', 'pending_approval', 'cancelled'))
);

create index if not exists quotations_project_idx on public.quotations (project_id);
create index if not exists quotations_customer_idx on public.quotations (customer_id);
create index if not exists quotations_status_idx on public.quotations (status) where archived_at is null;
create index if not exists quotations_created_at_idx on public.quotations (created_at desc);
create index if not exists quotations_previous_idx on public.quotations (previous_version_id);
create index if not exists quotations_snapshot_idx on public.quotations (manufacturing_snapshot_id);
create index if not exists quotations_created_by_idx on public.quotations (created_by);
create index if not exists quotations_approved_by_idx on public.quotations (approved_by);

create table if not exists public.quotation_internals (
  quotation_id   uuid primary key references public.quotations (id) on delete cascade,
  -- Pricing configuration used (margin, labor, installation, transport, extra expenses).
  pricing        jsonb not null default '{}'::jsonb check (jsonb_typeof(pricing) = 'object'),
  cost_total     numeric(12, 2) check (cost_total >= 0),
  internal_notes text check (char_length(internal_notes) <= 5000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.quotation_items (
  id               uuid primary key default gen_random_uuid(),
  quotation_id     uuid not null references public.quotations (id) on delete cascade,
  position         integer not null default 0 check (position >= 0),
  description      text not null check (char_length(description) between 1 and 500),
  category         text not null check (category in (
                     'boards', 'panels', 'edge_banding', 'hardware', 'handles', 'hinges', 'drawer_systems', 'countertops',
                     'accessories', 'labor', 'installation', 'transport', 'other')),
  quantity         numeric(12, 3) not null check (quantity > 0),
  unit             text not null check (unit in ('sheet', 'm2', 'm', 'pcs', 'pair', 'set', 'h', 'lump')),
  -- Customer price per unit; null = price missing.
  unit_price       numeric(12, 2) check (unit_price >= 0),
  total_price      numeric(12, 2),
  -- Where a generated line comes from (e.g. `bom:board:<material>`); null for manual lines.
  source_reference text check (char_length(source_reference) <= 300),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint quotation_items_total_rule check (
    (unit_price is null and total_price is null) or total_price = round(quantity * unit_price, 2))
);
create index if not exists quotation_items_quotation_idx on public.quotation_items (quotation_id, position);

create table if not exists public.quotation_item_costs (
  item_id      uuid primary key references public.quotation_items (id) on delete cascade,
  quotation_id uuid not null references public.quotations (id) on delete cascade,
  unit_cost    numeric(12, 4) check (unit_cost >= 0),
  cost_total   numeric(12, 2) check (cost_total >= 0),
  cost_source  jsonb check (cost_source is null or jsonb_typeof(cost_source) = 'object'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists quotation_item_costs_quotation_idx on public.quotation_item_costs (quotation_id);

create table if not exists public.quotation_events (
  id               uuid primary key default gen_random_uuid(),
  quotation_id     uuid not null references public.quotations (id) on delete cascade,
  quotation_number text not null,
  version_number   integer not null,
  event_type       text not null check (event_type in ('created', 'revised', 'duplicated', 'updated', 'status_changed', 'shared', 'unshared', 'archived', 'restored')),
  from_status      text,
  to_status        text,
  details          jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  actor_id         uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists quotation_events_quotation_idx on public.quotation_events (quotation_id, created_at desc);
create index if not exists quotation_events_number_idx on public.quotation_events (quotation_number, created_at desc);
create index if not exists quotation_events_actor_idx on public.quotation_events (actor_id);

-- ---------------------------------------------------------------------------------------- quotation rules

-- Mirrored in features/quotations/status.ts.
create or replace function private.quotation_status_allowed(from_status text, to_status text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select from_status = to_status or to_status = any (case from_status
    when 'draft' then array['pending_approval', 'sent', 'cancelled']
    when 'pending_approval' then array['draft', 'sent', 'cancelled']
    when 'sent' then array['viewed', 'accepted', 'rejected', 'expired', 'cancelled']
    when 'viewed' then array['accepted', 'rejected', 'expired', 'cancelled']
    when 'accepted' then array['cancelled']
    else array[]::text[]
  end);
$$;

create or replace function private.quotation_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  proj record;
  prev record;
begin
  select p.customer_id, p.deleted_at into proj from public.projects p where p.id = new.project_id;
  if not found then
    raise exception 'Unknown project' using errcode = 'foreign_key_violation';
  end if;
  if proj.deleted_at is not null then
    raise exception 'Archived projects cannot get quotations' using errcode = 'check_violation';
  end if;
  if new.status <> 'draft' then
    raise exception 'New quotations start as drafts' using errcode = 'check_violation';
  end if;
  new.customer_id := proj.customer_id;

  if new.previous_version_id is not null then
    select q.project_id, q.quotation_number, q.superseded_at into prev from public.quotations q where q.id = new.previous_version_id;
    if not found or prev.project_id <> new.project_id then
      raise exception 'The previous version belongs to another project' using errcode = 'check_violation';
    end if;
    if prev.superseded_at is not null then
      raise exception 'Only the latest version of a quotation can be revised' using errcode = 'check_violation';
    end if;
    new.quotation_number := prev.quotation_number;
    new.version_number := (select max(q.version_number) + 1 from public.quotations q where q.quotation_number = prev.quotation_number);
  else
    new.version_number := 1;
  end if;
  return new;
end;
$$;

create or replace function private.quotation_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  status_keys constant text[] := array['status', 'status_changed_at', 'sent_at', 'approved_by', 'approved_at', 'accepted_at',
    'rejected_at', 'shared_with_client', 'archived_at', 'superseded_at', 'updated_at'];
begin
  if (new.project_id, new.customer_id, new.quotation_number, new.version_number, new.previous_version_id, new.created_by, new.created_at)
     is distinct from (old.project_id, old.customer_id, old.quotation_number, old.version_number, old.previous_version_id, old.created_by, old.created_at) then
    raise exception 'Quotation identity fields cannot be changed' using errcode = 'check_violation';
  end if;

  -- Only drafts are edited in place; anything sent or decided gets a new version instead.
  if old.status <> 'draft' and (to_jsonb(new) - status_keys) is distinct from (to_jsonb(old) - status_keys) then
    raise exception 'Only draft quotations can be edited; create a new version instead' using errcode = 'check_violation';
  end if;

  if new.status is distinct from old.status then
    if not private.quotation_status_allowed(old.status, new.status) then
      raise exception 'A quotation cannot move from % to %', old.status, new.status using errcode = 'check_violation';
    end if;
    if old.superseded_at is not null and new.status in ('pending_approval', 'sent', 'viewed', 'accepted') then
      raise exception 'A newer version of this quotation exists' using errcode = 'check_violation';
    end if;
    if old.status in ('draft', 'pending_approval') and new.status in ('pending_approval', 'sent') then
      if not new.pricing_complete or not exists (select 1 from public.quotation_items i where i.quotation_id = new.id) then
        raise exception 'The quotation has missing prices or no items' using errcode = 'check_violation';
      end if;
      if new.valid_until is null or new.valid_until < current_date then
        raise exception 'The quotation needs a validity date in the future' using errcode = 'check_violation';
      end if;
      if new.archived_at is not null then
        raise exception 'Archived quotations cannot be sent' using errcode = 'check_violation';
      end if;
    end if;
    new.status_changed_at := now();
    if new.status = 'sent' then
      new.sent_at := coalesce(old.sent_at, now());
      new.approved_by := (select auth.uid());
      new.approved_at := now();
    elsif new.status = 'accepted' then
      new.accepted_at := now();
    elsif new.status = 'rejected' then
      new.rejected_at := now();
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.quotation_item_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target uuid := case when tg_op = 'DELETE' then old.quotation_id else new.quotation_id end;
  parent_status text;
begin
  if tg_op = 'UPDATE' and new.quotation_id <> old.quotation_id then
    raise exception 'quotation_id cannot be changed' using errcode = 'check_violation';
  end if;
  select q.status into parent_status from public.quotations q where q.id = target;
  -- Missing parent = cascade from a deleted quotation.
  if found and parent_status <> 'draft' then
    raise exception 'Only draft quotations can be edited; create a new version instead' using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- History written with the definer's rights: the app never inserts events itself.
create or replace function private.quotation_events_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.quotation_events (quotation_id, quotation_number, version_number, event_type, to_status, details, actor_id)
    values (new.id, new.quotation_number, new.version_number,
      case when new.previous_version_id is not null then 'revised'
           when new.change_summary ->> 'kind' = 'duplicate' then 'duplicated'
           else 'created' end,
      new.status,
      jsonb_build_object('total_amount', new.total_amount, 'currency', new.currency, 'previous_version_id', new.previous_version_id,
        'manufacturing_snapshot_id', new.manufacturing_snapshot_id, 'changes', new.change_summary),
      actor);
    if new.previous_version_id is not null then
      update public.quotations set superseded_at = now() where id = new.previous_version_id and superseded_at is null;
    end if;
    return null;
  end if;

  if new.status is distinct from old.status then
    insert into public.quotation_events (quotation_id, quotation_number, version_number, event_type, from_status, to_status, details, actor_id)
    values (new.id, new.quotation_number, new.version_number, 'status_changed', old.status, new.status,
      jsonb_build_object('total_amount', new.total_amount), actor);
  end if;
  if (new.subtotal, new.discount, new.tax_amount, new.total_amount, new.valid_until)
     is distinct from (old.subtotal, old.discount, old.tax_amount, old.total_amount, old.valid_until) then
    insert into public.quotation_events (quotation_id, quotation_number, version_number, event_type, details, actor_id)
    values (new.id, new.quotation_number, new.version_number, 'updated',
      jsonb_build_object('old_total', old.total_amount, 'new_total', new.total_amount, 'old_subtotal', old.subtotal,
        'new_subtotal', new.subtotal, 'old_valid_until', old.valid_until, 'new_valid_until', new.valid_until), actor);
  end if;
  if new.shared_with_client is distinct from old.shared_with_client then
    insert into public.quotation_events (quotation_id, quotation_number, version_number, event_type, actor_id)
    values (new.id, new.quotation_number, new.version_number, case when new.shared_with_client then 'shared' else 'unshared' end, actor);
  end if;
  if (new.archived_at is null) is distinct from (old.archived_at is null) then
    insert into public.quotation_events (quotation_id, quotation_number, version_number, event_type, actor_id)
    values (new.id, new.quotation_number, new.version_number, case when new.archived_at is null then 'restored' else 'archived' end, actor);
  end if;
  return null;
end;
$$;
revoke all on function private.quotation_events_log() from public, anon, authenticated;

-- Deleting a draft revision makes the previous version the latest one again.
create or replace function private.quotation_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.previous_version_id is not null then
    update public.quotations set superseded_at = null where id = old.previous_version_id;
  end if;
  return null;
end;
$$;
revoke all on function private.quotation_after_delete() from public, anon, authenticated;

create or replace trigger quotation_after_delete after delete on public.quotations
  for each row execute function private.quotation_after_delete();
create or replace trigger quotation_before_insert before insert on public.quotations
  for each row execute function private.quotation_before_insert();
create or replace trigger quotation_before_update before update on public.quotations
  for each row execute function private.quotation_before_update();
create or replace trigger quotation_events after insert or update on public.quotations
  for each row execute function private.quotation_events_log();
create or replace trigger quotation_item_guard before insert or update or delete on public.quotation_items
  for each row execute function private.quotation_item_guard();
create or replace trigger quotation_item_cost_guard before insert or update or delete on public.quotation_item_costs
  for each row execute function private.quotation_item_guard();

-- ---------------------------------------------------------------------------------------- quotation writes

-- Replaces the item list of a draft (ids are client-generated UUIDs so repeated saves never duplicate) and checks that
-- the header totals equal the items. SECURITY INVOKER: RLS applies.
create or replace function private.write_quotation_items(p_quotation_id uuid, p_items jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  q record;
  item_sum numeric;
  missing boolean;
begin
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'Items must be an array' using errcode = 'invalid_parameter_value';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    join public.quotation_items i on i.id = (e ->> 'id')::uuid
    where i.quotation_id <> p_quotation_id
  ) then
    raise exception 'Item belongs to another quotation' using errcode = 'check_violation';
  end if;

  delete from public.quotation_items i
  where i.quotation_id = p_quotation_id
    and i.id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_items) e);

  insert into public.quotation_items (id, quotation_id, position, description, category, quantity, unit, unit_price, total_price, source_reference)
  select (e ->> 'id')::uuid, p_quotation_id, (e ->> 'position')::integer, e ->> 'description', e ->> 'category',
         (e ->> 'quantity')::numeric, e ->> 'unit', (e ->> 'unit_price')::numeric, (e ->> 'total_price')::numeric, e ->> 'source_reference'
  from jsonb_array_elements(p_items) e
  on conflict (id) do update set
    position = excluded.position, description = excluded.description, category = excluded.category,
    quantity = excluded.quantity, unit = excluded.unit, unit_price = excluded.unit_price,
    total_price = excluded.total_price, source_reference = excluded.source_reference
  where (quotation_items.position, quotation_items.description, quotation_items.category, quotation_items.quantity,
         quotation_items.unit, quotation_items.unit_price, quotation_items.total_price, quotation_items.source_reference)
     is distinct from (excluded.position, excluded.description, excluded.category, excluded.quantity,
         excluded.unit, excluded.unit_price, excluded.total_price, excluded.source_reference);

  insert into public.quotation_item_costs (item_id, quotation_id, unit_cost, cost_total, cost_source)
  select (e ->> 'id')::uuid, p_quotation_id, (e ->> 'unit_cost')::numeric, (e ->> 'cost_total')::numeric, e -> 'cost_source'
  from jsonb_array_elements(p_items) e
  on conflict (item_id) do update set unit_cost = excluded.unit_cost, cost_total = excluded.cost_total, cost_source = excluded.cost_source
  where (quotation_item_costs.unit_cost, quotation_item_costs.cost_total, quotation_item_costs.cost_source)
     is distinct from (excluded.unit_cost, excluded.cost_total, excluded.cost_source);

  select qq.subtotal, qq.pricing_complete into q from public.quotations qq where qq.id = p_quotation_id;
  select coalesce(sum(i.total_price), 0), bool_or(i.unit_price is null) into item_sum, missing
  from public.quotation_items i where i.quotation_id = p_quotation_id;
  if q.subtotal <> item_sum or q.pricing_complete = coalesce(missing, false) then
    raise exception 'Quotation totals do not match its items' using errcode = 'data_exception';
  end if;
end;
$$;

create or replace function public.create_quotation(
  p_project_id uuid,
  p_header jsonb,
  p_items jsonb,
  p_internal jsonb,
  p_previous_version_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.quotations (
    project_id, previous_version_id, currency, subtotal, discount_type, discount_value, discount, tax_rate, tax_amount,
    total_amount, pricing_complete, valid_until, notes, terms, manufacturing_snapshot_id, source_project_version, change_summary
  ) values (
    p_project_id, p_previous_version_id, p_header ->> 'currency', (p_header ->> 'subtotal')::numeric, p_header ->> 'discount_type',
    (p_header ->> 'discount_value')::numeric, (p_header ->> 'discount')::numeric, (p_header ->> 'tax_rate')::numeric,
    (p_header ->> 'tax_amount')::numeric, (p_header ->> 'total_amount')::numeric, (p_header ->> 'pricing_complete')::boolean,
    (p_header ->> 'valid_until')::date, p_header ->> 'notes', p_header ->> 'terms', (p_header ->> 'manufacturing_snapshot_id')::uuid,
    (p_header ->> 'source_project_version')::integer, p_header -> 'change_summary'
  ) returning id into new_id;

  perform private.write_quotation_items(new_id, p_items);

  insert into public.quotation_internals (quotation_id, pricing, cost_total, internal_notes)
  values (new_id, coalesce(p_internal -> 'pricing', '{}'::jsonb), (p_internal ->> 'cost_total')::numeric, p_internal ->> 'internal_notes');
  return new_id;
end;
$$;

create or replace function public.save_quotation_draft(
  p_quotation_id uuid,
  p_expected_updated_at timestamptz,
  p_header jsonb,
  p_items jsonb,
  p_internal jsonb
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_at timestamptz;
begin
  update public.quotations set
    currency = p_header ->> 'currency',
    subtotal = (p_header ->> 'subtotal')::numeric,
    discount_type = p_header ->> 'discount_type',
    discount_value = (p_header ->> 'discount_value')::numeric,
    discount = (p_header ->> 'discount')::numeric,
    tax_rate = (p_header ->> 'tax_rate')::numeric,
    tax_amount = (p_header ->> 'tax_amount')::numeric,
    total_amount = (p_header ->> 'total_amount')::numeric,
    pricing_complete = (p_header ->> 'pricing_complete')::boolean,
    valid_until = (p_header ->> 'valid_until')::date,
    notes = p_header ->> 'notes',
    terms = p_header ->> 'terms',
    manufacturing_snapshot_id = (p_header ->> 'manufacturing_snapshot_id')::uuid,
    source_project_version = (p_header ->> 'source_project_version')::integer,
    updated_at = now()
  where id = p_quotation_id and updated_at = p_expected_updated_at
  returning updated_at into saved_at;

  if saved_at is null then
    if exists (select 1 from public.quotations where id = p_quotation_id) then
      raise exception 'The quotation was changed by someone else' using errcode = 'serialization_failure';
    end if;
    raise exception 'Unknown quotation' using errcode = 'no_data_found';
  end if;

  perform private.write_quotation_items(p_quotation_id, p_items);

  insert into public.quotation_internals (quotation_id, pricing, cost_total, internal_notes)
  values (p_quotation_id, coalesce(p_internal -> 'pricing', '{}'::jsonb), (p_internal ->> 'cost_total')::numeric, p_internal ->> 'internal_notes')
  on conflict (quotation_id) do update set
    pricing = excluded.pricing, cost_total = excluded.cost_total, internal_notes = excluded.internal_notes;
  return saved_at;
end;
$$;

revoke all on function public.create_quotation(uuid, jsonb, jsonb, jsonb, uuid) from public, anon;
revoke all on function public.save_quotation_draft(uuid, timestamptz, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.create_quotation(uuid, jsonb, jsonb, jsonb, uuid) to authenticated;
grant execute on function public.save_quotation_draft(uuid, timestamptz, jsonb, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------- quotation RLS

-- Clients see a quotation only after it was sent and explicitly shared, and only while the project is shared with them.
create or replace function private.can_view_quotation(target_quotation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1 from public.quotations q
    where q.id = target_quotation_id
      and q.shared_with_client
      and q.archived_at is null
      and q.status in ('sent', 'viewed', 'accepted', 'rejected', 'expired')
      and private.has_client_share(q.project_id)
  );
$$;
revoke all on function private.can_view_quotation(uuid) from public, anon;
grant execute on function private.can_view_quotation(uuid) to authenticated;

alter table public.workshop_settings enable row level security;
alter table public.catalog_prices enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_internals enable row level security;
alter table public.quotation_items enable row level security;
alter table public.quotation_item_costs enable row level security;
alter table public.quotation_events enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['workshop_settings', 'catalog_prices', 'quotation_internals', 'quotation_item_costs'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('create policy "%s: admins select" on public.%I for select to authenticated using ((select private.is_admin()))', t, t);
    execute format('create policy "%s: admins insert" on public.%I for insert to authenticated with check ((select private.is_admin()))', t, t);
    execute format('create policy "%s: admins update" on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t, t);
    execute format('create policy "%s: admins delete" on public.%I for delete to authenticated using ((select private.is_admin()))', t, t);
  end loop;
end;
$$;
revoke all on public.quotations, public.quotation_items, public.quotation_events from anon;

create policy "quotations: admins or shared clients select" on public.quotations
  for select to authenticated
  using ((select private.is_admin()) or private.can_view_quotation(id));
create policy "quotations: admins insert" on public.quotations
  for insert to authenticated
  with check ((select private.is_admin()) and created_by = (select auth.uid()));
create policy "quotations: admins update" on public.quotations
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "quotations: admins delete drafts" on public.quotations
  for delete to authenticated
  using ((select private.is_admin()) and status = 'draft');

create policy "quotation_items: admins or shared clients select" on public.quotation_items
  for select to authenticated
  using (private.can_view_quotation(quotation_id));
create policy "quotation_items: admins insert" on public.quotation_items
  for insert to authenticated with check ((select private.is_admin()));
create policy "quotation_items: admins update" on public.quotation_items
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "quotation_items: admins delete" on public.quotation_items
  for delete to authenticated using ((select private.is_admin()));

-- Written by trigger only: no insert/update/delete policies.
create policy "quotation_events: admins select" on public.quotation_events
  for select to authenticated using ((select private.is_admin()));

-- =============================================================================================== production

create sequence if not exists public.production_order_number_seq;
grant usage on sequence public.production_order_number_seq to authenticated;

-- Mirrored in features/production/status.ts.
create or replace function private.production_stage_index(stage text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select array_position(array['design_approved', 'materials_preparation', 'cutting', 'edge_banding', 'drilling', 'assembly',
    'quality_control', 'ready_for_installation', 'installation', 'completed'], stage);
$$;

-- One stage forward, one stage back (rework), or cancel; completed and cancelled are final.
create or replace function private.production_status_allowed(from_status text, to_status text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select from_status = to_status or (
    from_status not in ('completed', 'cancelled') and (
      to_status = 'cancelled'
      or abs(private.production_stage_index(to_status) - private.production_stage_index(from_status)) = 1
    )
  );
$$;

create table if not exists public.production_orders (
  id                        uuid primary key default gen_random_uuid(),
  order_number              text not null unique
                            default ('PO' || to_char(now(), 'YY') || '-' || lpad(nextval('public.production_order_number_seq')::text, 4, '0'))
                            check (order_number ~ '^[A-Z0-9][A-Z0-9-]{1,31}$'),
  project_id                uuid not null references public.projects (id) on delete restrict,
  quotation_id              uuid references public.quotations (id) on delete set null,
  -- The immutable manufacturing result this order was created from (documents, BOM, cutting list).
  manufacturing_snapshot_id uuid not null references public.manufacturing_snapshots (id) on delete restrict,
  source_project_version    integer,
  source_input_hash         text not null,
  status                    text not null default 'design_approved' check (status in (
                              'design_approved', 'materials_preparation', 'cutting', 'edge_banding', 'drilling', 'assembly',
                              'quality_control', 'ready_for_installation', 'installation', 'completed', 'cancelled')),
  priority                  text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  planned_start_date        date,
  planned_completion_date   date,
  actual_start_date         date,
  actual_completion_date    date,
  assigned_to               uuid references public.profiles (id) on delete set null,
  notes                     text check (char_length(notes) <= 5000),
  status_changed_at         timestamptz,
  status_changed_by         uuid references public.profiles (id) on delete set null,
  created_by                uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint production_orders_planned_dates check (planned_completion_date is null or planned_start_date is null or planned_completion_date >= planned_start_date),
  constraint production_orders_actual_dates check (actual_completion_date is null or actual_start_date is null or actual_completion_date >= actual_start_date)
);
create index if not exists production_orders_project_idx on public.production_orders (project_id);
create index if not exists production_orders_status_idx on public.production_orders (status, priority);
create index if not exists production_orders_assigned_idx on public.production_orders (assigned_to);
create index if not exists production_orders_due_idx on public.production_orders (planned_completion_date) where status not in ('completed', 'cancelled');
create index if not exists production_orders_quotation_idx on public.production_orders (quotation_id);
create index if not exists production_orders_snapshot_idx on public.production_orders (manufacturing_snapshot_id);
create index if not exists production_orders_created_by_idx on public.production_orders (created_by);
create index if not exists production_orders_status_changed_by_idx on public.production_orders (status_changed_by);

create table if not exists public.production_tasks (
  id                  uuid primary key default gen_random_uuid(),
  production_order_id uuid not null references public.production_orders (id) on delete cascade,
  stage               text not null check (stage in (
                        'design_approved', 'materials_preparation', 'cutting', 'edge_banding', 'drilling', 'assembly',
                        'quality_control', 'ready_for_installation', 'installation', 'completed')),
  title               text not null check (char_length(title) between 1 and 200),
  description         text check (char_length(description) <= 5000),
  status              text not null default 'todo' check (status in ('todo', 'in_progress', 'blocked', 'done', 'cancelled')),
  assigned_to         uuid references public.profiles (id) on delete set null,
  priority            text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  planned_start_date  date,
  due_date            date,
  completed_at        timestamptz,
  notes               text check (char_length(notes) <= 5000),
  created_by          uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint production_tasks_dates check (due_date is null or planned_start_date is null or due_date >= planned_start_date)
);
create index if not exists production_tasks_order_idx on public.production_tasks (production_order_id, stage);
create index if not exists production_tasks_assigned_idx on public.production_tasks (assigned_to);
create index if not exists production_tasks_due_idx on public.production_tasks (due_date) where status not in ('done', 'cancelled');
create index if not exists production_tasks_created_by_idx on public.production_tasks (created_by);

create table if not exists public.installations (
  id                  uuid primary key default gen_random_uuid(),
  production_order_id uuid not null unique references public.production_orders (id) on delete cascade,
  planned_start       timestamptz not null,
  planned_end         timestamptz not null,
  address             text not null check (char_length(address) between 1 and 1000),
  contact_name        text check (char_length(contact_name) <= 200),
  contact_phone       text check (char_length(contact_phone) <= 50),
  contact_email       text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status              text not null default 'planned' check (status in ('planned', 'in_progress', 'completed', 'cancelled')),
  completed_at        timestamptz,
  notes               text check (char_length(notes) <= 5000),
  created_by          uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint installations_window check (planned_end > planned_start)
);
create index if not exists installations_window_idx on public.installations (planned_start, planned_end) where status in ('planned', 'in_progress');
create index if not exists installations_created_by_idx on public.installations (created_by);

create table if not exists public.installation_team (
  installation_id uuid not null references public.installations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  created_at      timestamptz not null default now(),
  primary key (installation_id, user_id)
);
create index if not exists installation_team_user_idx on public.installation_team (user_id);

create table if not exists public.production_events (
  id                  uuid primary key default gen_random_uuid(),
  production_order_id uuid not null references public.production_orders (id) on delete cascade,
  task_id             uuid references public.production_tasks (id) on delete set null,
  event_type          text not null check (event_type in (
                        'order_created', 'status_changed', 'order_assigned', 'task_created', 'task_assigned', 'task_status_changed',
                        'task_completed', 'installation_scheduled', 'installation_rescheduled', 'installation_status_changed',
                        'installation_team_changed')),
  from_value          text,
  to_value            text,
  details             jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  actor_id            uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now()
);
create index if not exists production_events_order_idx on public.production_events (production_order_id, created_at desc);
create index if not exists production_events_task_idx on public.production_events (task_id);
create index if not exists production_events_actor_idx on public.production_events (actor_id);

-- ---------------------------------------------------------------------------------------- production helpers

create or replace function private.production_order_project_id(target_order_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select project_id from public.production_orders where id = target_order_id; $$;

-- Admins and project leads/designers manage production of a project.
create or replace function private.can_manage_production(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.is_admin() or private.can_edit_project(target_project_id); $$;

-- Staff with project access, or the employee assigned to the order, one of its tasks or its installation team.
create or replace function private.can_view_production_order(target_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() and exists (
    select 1 from public.production_orders o
    where o.id = target_order_id and (
      private.is_admin()
      or private.is_project_member(o.project_id)
      or o.assigned_to = (select auth.uid())
      or exists (select 1 from public.production_tasks t where t.production_order_id = o.id and t.assigned_to = (select auth.uid()))
      or exists (select 1 from public.installations i join public.installation_team it on it.installation_id = i.id
                 where i.production_order_id = o.id and it.user_id = (select auth.uid()))
    )
  );
$$;

-- An assignee must be active staff with access to the project (admin or project member).
create or replace function private.is_authorized_assignee(target_user_id uuid, target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = target_user_id and p.is_active)
     and (private.user_has_role(target_user_id, array['admin'])
          or (private.user_has_role(target_user_id, array['employee'])
              and exists (select 1 from public.project_members pm where pm.project_id = target_project_id and pm.user_id = target_user_id)));
$$;

-- True when a team member of this installation has another active installation overlapping its time window.
create or replace function private.installation_has_conflict(target_installation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.installations a
    join public.installation_team ta on ta.installation_id = a.id
    join public.installation_team tb on tb.user_id = ta.user_id and tb.installation_id <> a.id
    join public.installations b on b.id = tb.installation_id
    where a.id = target_installation_id
      and a.status in ('planned', 'in_progress')
      and b.status in ('planned', 'in_progress')
      and tstzrange(a.planned_start, a.planned_end) && tstzrange(b.planned_start, b.planned_end)
  );
$$;

do $$
declare
  f text;
begin
  foreach f in array array['production_order_project_id(uuid)', 'can_manage_production(uuid)', 'can_view_production_order(uuid)',
    'is_authorized_assignee(uuid, uuid)', 'installation_has_conflict(uuid)'] loop
    execute format('revoke all on function private.%s from public, anon', f);
    execute format('grant execute on function private.%s to authenticated', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------- production triggers

create or replace function private.production_order_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  proj record;
  snap record;
  qstatus text;
  qproject uuid;
  manager boolean;
begin
  if tg_op = 'INSERT' then
    select p.status, p.deleted_at into proj from public.projects p where p.id = new.project_id;
    if not found or proj.deleted_at is not null then
      raise exception 'Unknown or archived project' using errcode = 'check_violation';
    end if;
    if proj.status not in ('approved', 'in_production') then
      raise exception 'Production orders need an approved project' using errcode = 'check_violation';
    end if;
    select s.project_id, s.status, s.project_version, s.input_hash into snap
    from public.manufacturing_snapshots s where s.id = new.manufacturing_snapshot_id;
    if not found or snap.project_id <> new.project_id then
      raise exception 'The manufacturing snapshot belongs to another project' using errcode = 'check_violation';
    end if;
    if snap.status = 'blocked' then
      raise exception 'The manufacturing data has blocking errors' using errcode = 'check_violation';
    end if;
    if new.status <> 'design_approved' then
      raise exception 'Production orders start at design approved' using errcode = 'check_violation';
    end if;
    new.source_project_version := snap.project_version;
    new.source_input_hash := snap.input_hash;
    new.actual_start_date := null;
    new.actual_completion_date := null;
  else
    if (new.project_id, new.manufacturing_snapshot_id, new.source_project_version, new.source_input_hash, new.order_number, new.created_by, new.created_at)
       is distinct from (old.project_id, old.manufacturing_snapshot_id, old.source_project_version, old.source_input_hash, old.order_number, old.created_by, old.created_at) then
      raise exception 'The production source cannot be changed; create a new production order instead' using errcode = 'check_violation';
    end if;

    manager := private.can_manage_production(old.project_id);
    -- Assigned employees without edit rights may only move the stage and write notes.
    if not manager and (to_jsonb(new) - array['status', 'notes', 'status_changed_at', 'status_changed_by', 'actual_start_date', 'actual_completion_date', 'updated_at'])
       is distinct from (to_jsonb(old) - array['status', 'notes', 'status_changed_at', 'status_changed_by', 'actual_start_date', 'actual_completion_date', 'updated_at']) then
      raise exception 'Only project managers can change this production order' using errcode = 'insufficient_privilege';
    end if;

    if new.status is distinct from old.status then
      if not private.production_status_allowed(old.status, new.status) then
        raise exception 'A production order cannot move from % to %', old.status, new.status using errcode = 'check_violation';
      end if;
      if new.status = 'completed' and exists (
        select 1 from public.production_tasks t where t.production_order_id = new.id and t.status not in ('done', 'cancelled')
      ) then
        raise exception 'All tasks must be done or cancelled before the order is completed' using errcode = 'check_violation';
      end if;
      new.status_changed_at := now();
      new.status_changed_by := (select auth.uid());
      if old.status = 'design_approved' and new.actual_start_date is null then
        new.actual_start_date := current_date;
      end if;
      new.actual_completion_date := case when new.status = 'completed' then current_date end;
    end if;
  end if;

  if new.quotation_id is not null and (tg_op = 'INSERT' or new.quotation_id is distinct from old.quotation_id) then
    select q.status, q.project_id into qstatus, qproject from public.quotations q where q.id = new.quotation_id;
    if not found or qproject <> new.project_id or qstatus <> 'accepted' then
      raise exception 'Only an accepted quotation of the same project can be linked' using errcode = 'check_violation';
    end if;
  end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
     and not private.is_authorized_assignee(new.assigned_to, new.project_id) then
    raise exception 'The assignee has no access to this project' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function private.production_task_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ord record;
begin
  select o.project_id, o.status into ord from public.production_orders o where o.id = new.production_order_id;
  if tg_op = 'UPDATE' and new.production_order_id <> old.production_order_id then
    raise exception 'production_order_id cannot be changed' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' and ord.status in ('completed', 'cancelled') then
    raise exception 'Tasks cannot be added to a finished production order' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and not private.can_manage_production(ord.project_id)
     and (to_jsonb(new) - array['status', 'notes', 'completed_at', 'updated_at']) is distinct from (to_jsonb(old) - array['status', 'notes', 'completed_at', 'updated_at']) then
    raise exception 'Only project managers can change this task' using errcode = 'insufficient_privilege';
  end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
     and not private.is_authorized_assignee(new.assigned_to, ord.project_id) then
    raise exception 'The assignee has no access to this project' using errcode = 'check_violation';
  end if;
  if new.status = 'done' then
    new.completed_at := case when tg_op = 'UPDATE' and old.status = 'done' then old.completed_at else now() end;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create or replace function private.installation_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.production_order_id <> old.production_order_id then
    raise exception 'production_order_id cannot be changed' using errcode = 'check_violation';
  end if;
  if new.status = 'completed' then
    new.completed_at := case when tg_op = 'UPDATE' and old.status = 'completed' then old.completed_at else now() end;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

-- Runs after the row is written, so the check sees the new window/team (constraint triggers fire at statement end).
create or replace function private.installation_conflict_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := case when tg_table_name = 'installations' then new.id else new.installation_id end;
begin
  if private.installation_has_conflict(target) then
    raise exception 'An installation team member is already booked in this time window' using errcode = 'exclusion_violation';
  end if;
  return null;
end;
$$;

create or replace function private.installation_team_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  project uuid;
begin
  select o.project_id into project from public.installations i join public.production_orders o on o.id = i.production_order_id
  where i.id = new.installation_id;
  if not private.is_authorized_assignee(new.user_id, project) then
    raise exception 'The team member has no access to this project' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create or replace function private.production_events_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if tg_table_name = 'production_orders' then
    if tg_op = 'INSERT' then
      insert into public.production_events (production_order_id, event_type, to_value, details, actor_id)
      values (new.id, 'order_created', new.status, jsonb_build_object('manufacturing_snapshot_id', new.manufacturing_snapshot_id,
        'source_project_version', new.source_project_version, 'quotation_id', new.quotation_id, 'priority', new.priority), actor);
      if new.assigned_to is not null then
        insert into public.production_events (production_order_id, event_type, to_value, actor_id)
        values (new.id, 'order_assigned', new.assigned_to::text, actor);
      end if;
    else
      if new.status is distinct from old.status then
        insert into public.production_events (production_order_id, event_type, from_value, to_value, actor_id)
        values (new.id, 'status_changed', old.status, new.status, actor);
      end if;
      if new.assigned_to is distinct from old.assigned_to then
        insert into public.production_events (production_order_id, event_type, from_value, to_value, actor_id)
        values (new.id, 'order_assigned', old.assigned_to::text, new.assigned_to::text, actor);
      end if;
    end if;
  elsif tg_table_name = 'production_tasks' then
    if tg_op = 'INSERT' then
      insert into public.production_events (production_order_id, task_id, event_type, to_value, details, actor_id)
      values (new.production_order_id, new.id, 'task_created', new.status, jsonb_build_object('title', new.title, 'stage', new.stage), actor);
      if new.assigned_to is not null then
        insert into public.production_events (production_order_id, task_id, event_type, to_value, details, actor_id)
        values (new.production_order_id, new.id, 'task_assigned', new.assigned_to::text, jsonb_build_object('title', new.title), actor);
      end if;
    else
      if new.assigned_to is distinct from old.assigned_to then
        insert into public.production_events (production_order_id, task_id, event_type, from_value, to_value, details, actor_id)
        values (new.production_order_id, new.id, 'task_assigned', old.assigned_to::text, new.assigned_to::text, jsonb_build_object('title', new.title), actor);
      end if;
      if new.status is distinct from old.status then
        insert into public.production_events (production_order_id, task_id, event_type, from_value, to_value, details, actor_id)
        values (new.production_order_id, new.id, case when new.status = 'done' then 'task_completed' else 'task_status_changed' end,
          old.status, new.status, jsonb_build_object('title', new.title), actor);
      end if;
    end if;
  elsif tg_table_name = 'installations' then
    if tg_op = 'INSERT' then
      insert into public.production_events (production_order_id, event_type, to_value, details, actor_id)
      values (new.production_order_id, 'installation_scheduled', new.status,
        jsonb_build_object('planned_start', new.planned_start, 'planned_end', new.planned_end), actor);
    else
      if (new.planned_start, new.planned_end) is distinct from (old.planned_start, old.planned_end) then
        insert into public.production_events (production_order_id, event_type, details, actor_id)
        values (new.production_order_id, 'installation_rescheduled', jsonb_build_object('old_start', old.planned_start,
          'old_end', old.planned_end, 'planned_start', new.planned_start, 'planned_end', new.planned_end), actor);
      end if;
      if new.status is distinct from old.status then
        insert into public.production_events (production_order_id, event_type, from_value, to_value, actor_id)
        values (new.production_order_id, 'installation_status_changed', old.status, new.status, actor);
      end if;
    end if;
  elsif tg_table_name = 'installation_team' and tg_op = 'INSERT' then
    insert into public.production_events (production_order_id, event_type, details, actor_id)
    select i.production_order_id, 'installation_team_changed', jsonb_build_object('added', new.user_id), actor
    from public.installations i where i.id = new.installation_id;
  elsif tg_table_name = 'installation_team' then
    -- Missing installation = cascade from a deleted installation: nothing to log.
    insert into public.production_events (production_order_id, event_type, details, actor_id)
    select i.production_order_id, 'installation_team_changed', jsonb_build_object('removed', old.user_id), actor
    from public.installations i where i.id = old.installation_id;
  end if;
  return null;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['production_order_before_write()', 'production_task_before_write()', 'installation_conflict_check()',
    'installation_team_check()', 'production_events_log()'] loop
    execute format('revoke all on function private.%s from public, anon, authenticated', f);
  end loop;
end;
$$;

create or replace trigger production_order_before_write before insert or update on public.production_orders
  for each row execute function private.production_order_before_write();
create or replace trigger production_task_before_write before insert or update on public.production_tasks
  for each row execute function private.production_task_before_write();
create or replace trigger installation_before_write before insert or update on public.installations
  for each row execute function private.installation_before_write();
create or replace trigger installation_team_check before insert or update on public.installation_team
  for each row execute function private.installation_team_check();
create constraint trigger installation_conflict after insert or update of planned_start, planned_end, status on public.installations
  deferrable initially immediate
  for each row execute function private.installation_conflict_check();
create constraint trigger installation_team_conflict after insert on public.installation_team
  deferrable initially immediate
  for each row execute function private.installation_conflict_check();

create or replace trigger production_events after insert or update on public.production_orders
  for each row execute function private.production_events_log();
create or replace trigger production_events after insert or update on public.production_tasks
  for each row execute function private.production_events_log();
create or replace trigger production_events after insert or update on public.installations
  for each row execute function private.production_events_log();
create or replace trigger production_events after insert or delete on public.installation_team
  for each row execute function private.production_events_log();

-- Installation scheduling in one transaction: window/details, then the team (conflicts checked after each write).
create or replace function public.schedule_installation(
  p_production_order_id uuid,
  p_installation jsonb,
  p_team uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  installation uuid;
begin
  insert into public.installations (production_order_id, planned_start, planned_end, address, contact_name, contact_phone, contact_email, status, notes)
  values (p_production_order_id, (p_installation ->> 'planned_start')::timestamptz, (p_installation ->> 'planned_end')::timestamptz,
    p_installation ->> 'address', p_installation ->> 'contact_name', p_installation ->> 'contact_phone', p_installation ->> 'contact_email',
    p_installation ->> 'status', p_installation ->> 'notes')
  on conflict (production_order_id) do update set
    planned_start = excluded.planned_start, planned_end = excluded.planned_end, address = excluded.address,
    contact_name = excluded.contact_name, contact_phone = excluded.contact_phone, contact_email = excluded.contact_email,
    status = excluded.status, notes = excluded.notes
  returning id into installation;

  delete from public.installation_team where installation_id = installation and user_id <> all (coalesce(p_team, '{}'));
  insert into public.installation_team (installation_id, user_id)
  select installation, u from unnest(coalesce(p_team, '{}')) u
  on conflict do nothing;
  return installation;
end;
$$;
revoke all on function public.schedule_installation(uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.schedule_installation(uuid, jsonb, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------- production RLS

alter table public.production_orders enable row level security;
alter table public.production_tasks enable row level security;
alter table public.installations enable row level security;
alter table public.installation_team enable row level security;
alter table public.production_events enable row level security;
revoke all on public.production_orders, public.production_tasks, public.installations, public.installation_team, public.production_events from anon;

create policy "production_orders: staff select" on public.production_orders
  for select to authenticated using (private.can_view_production_order(id));
create policy "production_orders: managers insert" on public.production_orders
  for insert to authenticated with check (private.can_manage_production(project_id) and created_by = (select auth.uid()));
create policy "production_orders: managers or assignee update" on public.production_orders
  for update to authenticated
  using (private.can_manage_production(project_id) or assigned_to = (select auth.uid()))
  with check (private.can_manage_production(project_id) or assigned_to = (select auth.uid()));
create policy "production_orders: admins delete" on public.production_orders
  for delete to authenticated using ((select private.is_admin()));

create policy "production_tasks: staff select" on public.production_tasks
  for select to authenticated using (private.can_view_production_order(production_order_id));
create policy "production_tasks: managers insert" on public.production_tasks
  for insert to authenticated
  with check (private.can_manage_production(private.production_order_project_id(production_order_id)) and created_by = (select auth.uid()));
create policy "production_tasks: managers or assignee update" on public.production_tasks
  for update to authenticated
  using (private.can_manage_production(private.production_order_project_id(production_order_id)) or assigned_to = (select auth.uid()))
  with check (private.can_manage_production(private.production_order_project_id(production_order_id)) or assigned_to = (select auth.uid()));
create policy "production_tasks: managers delete" on public.production_tasks
  for delete to authenticated using (private.can_manage_production(private.production_order_project_id(production_order_id)));

create policy "installations: staff select" on public.installations
  for select to authenticated using (private.can_view_production_order(production_order_id));
create policy "installations: managers insert" on public.installations
  for insert to authenticated with check (private.can_manage_production(private.production_order_project_id(production_order_id)));
create policy "installations: managers update" on public.installations
  for update to authenticated
  using (private.can_manage_production(private.production_order_project_id(production_order_id)))
  with check (private.can_manage_production(private.production_order_project_id(production_order_id)));
create policy "installations: managers delete" on public.installations
  for delete to authenticated using (private.can_manage_production(private.production_order_project_id(production_order_id)));

create policy "installation_team: staff select" on public.installation_team
  for select to authenticated
  using (private.can_view_production_order((select i.production_order_id from public.installations i where i.id = installation_id)));
create policy "installation_team: managers insert" on public.installation_team
  for insert to authenticated
  with check (private.can_manage_production(private.production_order_project_id((select i.production_order_id from public.installations i where i.id = installation_id))));
create policy "installation_team: managers delete" on public.installation_team
  for delete to authenticated
  using (private.can_manage_production(private.production_order_project_id((select i.production_order_id from public.installations i where i.id = installation_id))));

create policy "production_events: staff select" on public.production_events
  for select to authenticated using (private.can_view_production_order(production_order_id));

-- =============================================================================================== shared triggers

do $$
declare
  t text;
begin
  foreach t in array array['workshop_settings', 'catalog_prices', 'quotations', 'quotation_internals', 'quotation_items',
    'quotation_item_costs', 'production_orders', 'production_tasks', 'installations'] loop
    execute format('create or replace trigger set_updated_at before update on public.%I
      for each row execute function private.set_updated_at()', t);
  end loop;
  -- Generic audit trail (admins read `audit_logs`). Items/costs are covered by quotation events and totals.
  foreach t in array array['workshop_settings', 'catalog_prices', 'quotations', 'production_orders', 'production_tasks', 'installations'] loop
    execute format('create or replace trigger audit_row after insert or update or delete on public.%I
      for each row execute function private.audit_row()', t);
  end loop;
end;
$$;
