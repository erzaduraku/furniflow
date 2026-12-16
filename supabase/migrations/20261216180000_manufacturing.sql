-- Manufacturing engine: material and hardware catalogs with manufacturing metadata, and immutable manufacturing
-- snapshots. Additive only.
--
-- Material and hardware ids are text so the ids already stored in cabinet configurations (e.g. `preview:white`) can be
-- given real manufacturing data by inserting a row with the same id. Thickness may be fractional (edge banding).
-- Snapshots are insert-only: regenerating inserts a new row, earlier results stay for audit. The app computes the
-- result server-side with the caller's session (RLS applies); `input_hash` fingerprints every input so a changed
-- cabinet, countertop, catalog row or setting marks the snapshot as outdated.

create table if not exists public.materials (
  id              text primary key check (char_length(id) between 1 and 100),
  name            text not null check (char_length(name) between 1 and 200),
  product_code    text check (char_length(product_code) <= 100),
  manufacturer    text check (char_length(manufacturer) <= 200),
  category        text not null check (category in ('melamine', 'mdf', 'hdf', 'plywood', 'solid_wood', 'worktop', 'edge_banding', 'other')),
  thickness_mm    numeric(6, 2) check (thickness_mm > 0),
  sheet_length_mm integer check (sheet_length_mm between 1 and 10000),
  sheet_width_mm  integer check (sheet_width_mm between 1 and 10000),
  has_grain       boolean not null default false,
  waste_pct       numeric(5, 2) check (waste_pct between 0 and 100),
  color           text check (color ~ '^#[0-9a-fA-F]{6}$'),
  roughness       numeric(3, 2) check (roughness between 0 and 1),
  texture_url     text,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint materials_sheet_pair check ((sheet_length_mm is null) = (sheet_width_mm is null))
);

create table if not exists public.hardware_items (
  id           text primary key check (char_length(id) between 1 and 100),
  name         text not null check (char_length(name) between 1 and 200),
  product_code text check (char_length(product_code) <= 100),
  manufacturer text check (char_length(manufacturer) <= 200),
  category     text not null check (category in ('hinge', 'runner', 'handle', 'legs', 'lift', 'pullout', 'connector', 'screw', 'shelf_support', 'other')),
  unit         text not null default 'pcs' check (unit in ('pcs', 'pair', 'set')),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace trigger set_updated_at before update on public.materials
  for each row execute function private.set_updated_at();
create or replace trigger set_updated_at before update on public.hardware_items
  for each row execute function private.set_updated_at();

alter table public.materials enable row level security;
alter table public.hardware_items enable row level security;

create policy "materials: staff select" on public.materials for select to authenticated using (private.is_staff());
create policy "materials: admins insert" on public.materials for insert to authenticated with check (private.is_admin());
create policy "materials: admins update" on public.materials for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy "materials: admins delete" on public.materials for delete to authenticated using (private.is_admin());

create policy "hardware_items: staff select" on public.hardware_items for select to authenticated using (private.is_staff());
create policy "hardware_items: admins insert" on public.hardware_items for insert to authenticated with check (private.is_admin());
create policy "hardware_items: admins update" on public.hardware_items for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy "hardware_items: admins delete" on public.hardware_items for delete to authenticated using (private.is_admin());

create table if not exists public.manufacturing_snapshots (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references public.projects (id) on delete cascade,
  -- Latest `project_versions.version_number` when generated (null = project had no version yet).
  project_version     integer,
  input_hash          text not null check (char_length(input_hash) between 8 and 64),
  calculation_version integer not null check (calculation_version > 0),
  engine_version      integer not null check (engine_version > 0),
  status              text not null check (status in ('blocked', 'review', 'ready')),
  error_count         integer not null default 0 check (error_count >= 0),
  warning_count       integer not null default 0 check (warning_count >= 0),
  settings            jsonb not null check (jsonb_typeof(settings) = 'object'),
  -- Full result: parts, cutting list, BOM, edge banding, hardware, cutting plans, issues.
  result              jsonb not null check (jsonb_typeof(result) = 'object'),
  created_by          uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now()
);

create index if not exists manufacturing_snapshots_project_idx on public.manufacturing_snapshots (project_id, created_at desc);
create index if not exists manufacturing_snapshots_created_by_idx on public.manufacturing_snapshots (created_by);

alter table public.manufacturing_snapshots enable row level security;

-- Staff with access to the project only (clients never see manufacturing data). No update policy: snapshots are immutable.
create policy "manufacturing_snapshots: staff select" on public.manufacturing_snapshots
  for select to authenticated
  using (private.is_staff() and private.can_view_project(project_id));

create policy "manufacturing_snapshots: editors insert" on public.manufacturing_snapshots
  for insert to authenticated
  with check (private.is_staff() and private.can_edit_project(project_id) and created_by = auth.uid());

create policy "manufacturing_snapshots: admins delete" on public.manufacturing_snapshots
  for delete to authenticated
  using (private.is_admin());
