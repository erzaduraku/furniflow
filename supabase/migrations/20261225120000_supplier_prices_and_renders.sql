-- Prompt 3: supplier price lists, workshop hardware rules and saved 3D renders. Additive only.

-- =========================================================================================== supplier price lists

create table if not exists public.supplier_price_lists (
  id          uuid primary key default gen_random_uuid(),
  supplier    text not null check (char_length(btrim(supplier)) between 1 and 200),
  name        text not null check (char_length(btrim(name)) between 1 and 200),
  imported_at timestamptz not null default now(),
  active      boolean not null default false,
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null
);
-- One workshop, at most one active list.
create unique index if not exists supplier_price_lists_one_active on public.supplier_price_lists (active) where active;
create index if not exists supplier_price_lists_imported_idx on public.supplier_price_lists (imported_at desc);
create index if not exists supplier_price_lists_created_by_idx on public.supplier_price_lists (created_by);

create table if not exists public.supplier_price_items (
  id       uuid primary key default gen_random_uuid(),
  list_id  uuid not null references public.supplier_price_lists (id) on delete cascade,
  code     text not null check (char_length(btrim(code)) between 1 and 100),
  name     text not null check (char_length(btrim(name)) between 1 and 300),
  category text not null check (category in ('doreza', 'shina', 'mentesha', 'kembe', 'tjeter')),
  unit     text not null check (unit in ('pcs', 'pair', 'set', 'm')),
  -- Null = the supplier sent no price ("pa çmim").
  price    numeric(12, 2) check (price >= 0),
  attrs    jsonb not null default '{}'::jsonb check (jsonb_typeof(attrs) = 'object'),
  unique (list_id, code)
);

alter table public.supplier_price_lists enable row level security;
alter table public.supplier_price_items enable row level security;
revoke all on public.supplier_price_lists from anon;
revoke all on public.supplier_price_items from anon;
grant select, insert, update, delete on public.supplier_price_lists, public.supplier_price_items to authenticated;

create policy "supplier_price_lists: staff select" on public.supplier_price_lists
  for select to authenticated using ((select private.is_staff()));
create policy "supplier_price_lists: admin insert" on public.supplier_price_lists
  for insert to authenticated with check ((select private.is_admin()));
create policy "supplier_price_lists: admin update" on public.supplier_price_lists
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "supplier_price_lists: admin delete" on public.supplier_price_lists
  for delete to authenticated using ((select private.is_admin()));

create policy "supplier_price_items: staff select" on public.supplier_price_items
  for select to authenticated using ((select private.is_staff()));
create policy "supplier_price_items: admin insert" on public.supplier_price_items
  for insert to authenticated with check ((select private.is_admin()));
create policy "supplier_price_items: admin update" on public.supplier_price_items
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "supplier_price_items: admin delete" on public.supplier_price_items
  for delete to authenticated using ((select private.is_admin()));

-- List and items in one transaction; the new list stays inactive until activated.
create or replace function public.import_price_list(p_supplier text, p_name text, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Only admins can import price lists' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 5000 then
    raise exception 'A price list needs between 1 and 5000 items' using errcode = 'check_violation';
  end if;

  insert into public.supplier_price_lists (supplier, name) values (btrim(p_supplier), btrim(p_name)) returning id into new_id;
  insert into public.supplier_price_items (list_id, code, name, category, unit, price, attrs)
  select new_id, btrim(i.code), btrim(i.name), i.category, i.unit, i.price, coalesce(i.attrs, '{}'::jsonb)
  from jsonb_to_recordset(p_items) as i(code text, name text, category text, unit text, price numeric, attrs jsonb);
  return new_id;
end;
$$;
revoke all on function public.import_price_list(text, text, jsonb) from public, anon;
grant execute on function public.import_price_list(text, text, jsonb) to authenticated;

create or replace function public.activate_price_list(p_list_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can activate price lists' using errcode = 'insufficient_privilege';
  end if;
  update public.supplier_price_lists set active = false where active and id <> p_list_id;
  update public.supplier_price_lists set active = true where id = p_list_id;
  if not found then
    raise exception 'Price list not found' using errcode = 'no_data_found';
  end if;
end;
$$;
revoke all on function public.activate_price_list(uuid) from public, anon;
grant execute on function public.activate_price_list(uuid) to authenticated;

-- =========================================================================================== workshop hardware rules

-- Null = the application defaults (handle length by front width, hinges by door height, legs by cabinet width).
alter table public.workshop_settings
  add column if not exists hardware_rules jsonb check (hardware_rules is null or jsonb_typeof(hardware_rules) = 'object');

-- workshop_settings is admin-only; staff designing a kitchen still need the hardware rules (and nothing else of it).
create or replace function public.workshop_hardware_rules()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$ select s.hardware_rules from public.workshop_settings s where private.is_staff() $$;
revoke all on function public.workshop_hardware_rules() from public, anon;
grant execute on function public.workshop_hardware_rules() to authenticated;

-- ============================================================================================ saved 3D renders

create table if not exists public.project_renders (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  room_id    uuid references public.rooms (id) on delete set null,
  path       text not null unique check (char_length(path) <= 500),
  label      text not null check (char_length(btrim(label)) between 1 and 200),
  -- Clients see a render only once staff share it.
  client_visible boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- The storage object must live in the project's own folder.
  constraint project_renders_path_in_project check (split_part(path, '/', 1) = project_id::text)
);
create index if not exists project_renders_project_idx on public.project_renders (project_id, created_at desc);
create index if not exists project_renders_room_idx on public.project_renders (room_id);
create index if not exists project_renders_created_by_idx on public.project_renders (created_by);

alter table public.project_renders enable row level security;
revoke all on public.project_renders from anon;
grant select, insert, delete on public.project_renders to authenticated;
revoke update on public.project_renders from authenticated;
grant update (client_visible) on public.project_renders to authenticated;

create policy "project_renders: staff, or clients when shared" on public.project_renders
  for select to authenticated
  using (private.can_view_project_internal(project_id) or (client_visible and private.has_client_share(project_id)));
create policy "project_renders: editors insert" on public.project_renders
  for insert to authenticated
  with check (
    private.can_edit_project(project_id)
    and (room_id is null or exists (select 1 from public.rooms r where r.id = room_id and r.project_id = project_renders.project_id))
  );
create policy "project_renders: editors delete" on public.project_renders
  for delete to authenticated using (private.can_edit_project(project_id));
-- Only `client_visible` can change (column grant); a render is replaced by saving a new one.
create policy "project_renders: editors share" on public.project_renders
  for update to authenticated using (private.can_edit_project(project_id)) with check (private.can_edit_project(project_id));

-- Private bucket, path `<project_id>/<uuid>.webp`, 1 MB, webp only (the browser compresses to about 300 KB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-renders', 'project-renders', false, 1048576, array['image/webp'])
on conflict (id) do nothing;

-- The subquery runs under the caller's RLS, so a client reaches only the files of renders shared with them.
create policy "project-renders: staff, or clients when shared" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'project-renders'
    and (private.can_view_project_internal(private.uuid_or_null(split_part(name, '/', 1)))
         or exists (select 1 from public.project_renders r where r.path = objects.name))
  );
create policy "project-renders: editors insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-renders' and private.can_edit_project(private.uuid_or_null(split_part(name, '/', 1))));
create policy "project-renders: editors delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-renders' and private.can_edit_project(private.uuid_or_null(split_part(name, '/', 1))));
