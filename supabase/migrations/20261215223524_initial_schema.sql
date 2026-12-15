-- FurniFlow initial schema. All lengths are integer millimeters (*_mm).

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Shared trigger: maintain updated_at
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- User management
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text check (full_name is null or char_length(full_name) between 1 and 200),
  phone       text check (phone is null or char_length(phone) between 3 and 50),
  avatar_url  text check (avatar_url is null or char_length(avatar_url) <= 2048),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint profiles_email_format check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
create unique index if not exists profiles_email_lower_key on public.profiles (lower(email));

create table if not exists public.roles (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique check (key in ('admin', 'employee', 'client')),
  name        text not null check (char_length(name) between 1 and 100),
  description text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.user_roles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role_id     uuid not null references public.roles (id) on delete restrict,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint user_roles_user_role_key unique (user_id, role_id)
);
create index if not exists user_roles_role_id_idx on public.user_roles (role_id);
create index if not exists user_roles_assigned_by_idx on public.user_roles (assigned_by);

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------
create table if not exists public.customers (
  id             uuid primary key default gen_random_uuid(),
  customer_type  text not null default 'individual' check (customer_type in ('individual', 'company')),
  name           text not null check (char_length(name) between 1 and 200),
  company_name   text check (company_name is null or char_length(company_name) between 1 and 200),
  email          text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone          text check (phone is null or char_length(phone) between 3 and 50),
  address_line1  text,
  address_line2  text,
  city           text,
  postal_code    text,
  country_code   char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  internal_notes text,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create index if not exists customers_name_idx on public.customers (lower(name)) where deleted_at is null;
create index if not exists customers_created_by_idx on public.customers (created_by);

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table if not exists public.projects (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.customers (id) on delete restrict,
  code         text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{1,31}$'),
  name         text not null check (char_length(name) between 1 and 200),
  description  text,
  status       text not null default 'draft'
               check (status in ('draft', 'design', 'review', 'approved', 'production', 'completed', 'cancelled')),
  site_address text,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists projects_customer_id_idx on public.projects (customer_id);
create index if not exists projects_status_idx on public.projects (status) where deleted_at is null;
create index if not exists projects_created_by_idx on public.projects (created_by);

-- Internal pricing is kept out of `projects` so it can be restricted to admins by RLS.
create table if not exists public.project_financials (
  project_id     uuid primary key references public.projects (id) on delete cascade,
  currency       char(3) not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  material_cost  numeric(12, 2) check (material_cost is null or material_cost >= 0),
  labor_cost     numeric(12, 2) check (labor_cost is null or labor_cost >= 0),
  quoted_price   numeric(12, 2) check (quoted_price is null or quoted_price >= 0),
  internal_notes text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.project_members (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  member_role text not null default 'designer' check (member_role in ('lead', 'designer', 'viewer')),
  added_by    uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint project_members_project_user_key unique (project_id, user_id)
);
create index if not exists project_members_user_id_idx on public.project_members (user_id);
create index if not exists project_members_added_by_idx on public.project_members (added_by);

create table if not exists public.project_versions (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  version_number integer not null check (version_number > 0),
  label          text check (label is null or char_length(label) between 1 and 200),
  notes          text,
  -- Design snapshot. Must never contain data from project_financials.
  snapshot       jsonb not null default '{}'::jsonb check (jsonb_typeof(snapshot) = 'object'),
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint project_versions_project_version_key unique (project_id, version_number)
);
create index if not exists project_versions_created_by_idx on public.project_versions (created_by);

-- ---------------------------------------------------------------------------
-- Rooms
-- ---------------------------------------------------------------------------
create table if not exists public.rooms (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects (id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 200),
  room_type         text not null default 'other'
                    check (room_type in ('kitchen', 'bathroom', 'bedroom', 'living_room', 'dining_room', 'office', 'hallway', 'wardrobe', 'other')),
  floor_level       integer not null default 0 check (floor_level between -10 and 200),
  ceiling_height_mm integer not null check (ceiling_height_mm between 1000 and 10000),
  sort_order        integer not null default 0,
  notes             text,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz
);
create index if not exists rooms_project_id_idx on public.rooms (project_id, sort_order) where deleted_at is null;
create index if not exists rooms_created_by_idx on public.rooms (created_by);

create table if not exists public.walls (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms (id) on delete cascade,
  sequence     integer not null check (sequence >= 0),
  start_x_mm   integer not null,
  start_y_mm   integer not null,
  end_x_mm     integer not null,
  end_y_mm     integer not null,
  thickness_mm integer not null default 100 check (thickness_mm between 10 and 2000),
  height_mm    integer check (height_mm is null or height_mm between 100 and 10000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint walls_room_sequence_key unique (room_id, sequence),
  constraint walls_non_zero_length check (start_x_mm <> end_x_mm or start_y_mm <> end_y_mm)
);

create table if not exists public.room_openings (
  id                 uuid primary key default gen_random_uuid(),
  wall_id            uuid not null references public.walls (id) on delete cascade,
  opening_type       text not null check (opening_type in ('door', 'window', 'passage', 'other')),
  offset_mm          integer not null check (offset_mm >= 0),
  width_mm           integer not null check (width_mm between 50 and 10000),
  height_mm          integer not null check (height_mm between 50 and 10000),
  sill_height_mm     integer not null default 0 check (sill_height_mm >= 0),
  swing              text check (swing is null or swing in ('left', 'right', 'double', 'sliding', 'none')),
  properties         jsonb not null default '{}'::jsonb check (jsonb_typeof(properties) = 'object'),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists room_openings_wall_id_idx on public.room_openings (wall_id);

create table if not exists public.room_obstacles (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.rooms (id) on delete cascade,
  wall_id       uuid references public.walls (id) on delete set null,
  obstacle_type text not null
                check (obstacle_type in ('column', 'beam', 'pipe', 'radiator', 'socket', 'switch', 'vent', 'window_sill', 'other')),
  label         text check (label is null or char_length(label) between 1 and 200),
  x_mm          integer not null,
  y_mm          integer not null,
  z_mm          integer not null default 0 check (z_mm >= 0),
  width_mm      integer not null check (width_mm > 0),
  depth_mm      integer not null check (depth_mm > 0),
  height_mm     integer not null check (height_mm > 0),
  rotation_deg  numeric(6, 2) not null default 0 check (rotation_deg >= 0 and rotation_deg < 360),
  properties    jsonb not null default '{}'::jsonb check (jsonb_typeof(properties) = 'object'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists room_obstacles_room_id_idx on public.room_obstacles (room_id);
create index if not exists room_obstacles_wall_id_idx on public.room_obstacles (wall_id);

-- ---------------------------------------------------------------------------
-- Access and security
-- ---------------------------------------------------------------------------
create table if not exists public.client_shares (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  client_id   uuid not null references public.profiles (id) on delete cascade,
  permission  text not null default 'view' check (permission in ('view', 'comment')),
  shared_by   uuid references public.profiles (id) on delete set null,
  expires_at  timestamptz,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint client_shares_expiry_after_creation check (expires_at is null or expires_at > created_at)
);
-- One active share per client and project; revoked shares are kept for history.
create unique index if not exists client_shares_active_key
  on public.client_shares (project_id, client_id) where revoked_at is null;
create index if not exists client_shares_client_id_idx on public.client_shares (client_id);
create index if not exists client_shares_shared_by_idx on public.client_shares (shared_by);

-- Append-only: rows are written by triggers and never updated.
create table if not exists public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null check (action in ('insert', 'update', 'delete')),
  table_name  text not null,
  record_id   uuid,
  -- No foreign key: audit history must outlive the project it describes.
  project_id  uuid,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists audit_logs_table_record_idx on public.audit_logs (table_name, record_id);
create index if not exists audit_logs_actor_id_idx on public.audit_logs (actor_id);
create index if not exists audit_logs_project_id_idx on public.audit_logs (project_id);
create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'roles', 'user_roles', 'customers', 'projects', 'project_financials',
    'project_members', 'project_versions', 'rooms', 'walls', 'room_openings',
    'room_obstacles', 'client_shares'
  ]
  loop
    execute format(
      'create or replace trigger set_updated_at before update on public.%I
         for each row execute function private.set_updated_at()', t);
  end loop;
end;
$$;
