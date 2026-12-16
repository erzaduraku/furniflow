-- Parametric furniture engine: persisted cabinet configurations. Additive only.
--
-- One row per cabinet instance in a project. `config` is the full engine configuration (JSONB: flexible parameters,
-- validated in the app with Zod and regenerated server-side before saving); `components` is the generated part list
-- snapshot of `engine_version` (regenerable from `config`, kept for later cutting lists and audits).
-- Dimensions are duplicated as integer columns for listing/filtering. Material IDs live inside `config` until a
-- materials table exists. Placement in a room (position/rotation) is not part of this phase.

create table if not exists public.furniture_items (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  room_id        uuid references public.rooms (id) on delete set null,
  category       text not null check (category in ('base', 'wall', 'tall')),
  cabinet_type   text not null check (char_length(cabinet_type) between 1 and 50),
  name           text not null check (char_length(name) between 1 and 120),
  width_mm       integer not null check (width_mm between 1 and 3000),
  height_mm      integer not null check (height_mm between 1 and 3000),
  depth_mm       integer not null check (depth_mm between 1 and 1000),
  config         jsonb not null check (jsonb_typeof(config) = 'object'),
  components     jsonb not null default '[]'::jsonb check (jsonb_typeof(components) = 'array'),
  engine_version integer not null check (engine_version > 0),
  sort_order     integer not null default 0,
  created_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists furniture_items_project_idx on public.furniture_items (project_id, sort_order);
create index if not exists furniture_items_room_idx on public.furniture_items (room_id);
create index if not exists furniture_items_created_by_idx on public.furniture_items (created_by);

create or replace trigger set_updated_at before update on public.furniture_items
  for each row execute function private.set_updated_at();

create or replace trigger prevent_parent_change before update on public.furniture_items
  for each row execute function private.prevent_parent_change('project_id');

-- A cabinet may reference a room only from its own project.
create or replace function private.check_furniture_room()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.room_id is not null and private.room_project_id(new.room_id) is distinct from new.project_id then
    raise exception 'room belongs to another project' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.check_furniture_room() from public, anon, authenticated;

create or replace trigger check_furniture_room before insert or update of room_id, project_id on public.furniture_items
  for each row execute function private.check_furniture_room();

alter table public.furniture_items enable row level security;

create policy "furniture_items: select" on public.furniture_items
  for select to authenticated
  using (private.can_view_project(project_id));

create policy "furniture_items: editors insert" on public.furniture_items
  for insert to authenticated
  with check (private.can_edit_project(project_id));

create policy "furniture_items: editors update" on public.furniture_items
  for update to authenticated
  using (private.can_edit_project(project_id))
  with check (private.can_edit_project(project_id));

create policy "furniture_items: editors delete" on public.furniture_items
  for delete to authenticated
  using (private.can_edit_project(project_id));
