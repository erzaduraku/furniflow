-- "Të miat": cabinets and groups a firm saves from its kitchens, to put them into the next ones (Rregullo › Shto).

create table public.kitchen_components (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default private.current_org_id() references public.organizations (id) on delete cascade,
  name            text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  -- The cabinets from left to right; the app checks each one again before it uses it.
  items           jsonb not null check (
    case when jsonb_typeof(items) = 'array' then jsonb_array_length(items) between 1 and 30 and pg_column_size(items) <= 262144 else false end),
  created_by      uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);
create unique index kitchen_components_name_key on public.kitchen_components (organization_id, lower(name));
create index kitchen_components_created_by_idx on public.kitchen_components (created_by);

alter table public.kitchen_components enable row level security;
revoke all on public.kitchen_components from anon, authenticated;
grant select, delete on public.kitchen_components to authenticated;
-- The firm, the author and the time come from the defaults, not from the browser.
grant insert (name, items) on public.kitchen_components to authenticated;

create policy "kitchen_components: staff select" on public.kitchen_components
  for select to authenticated using ((select private.is_staff()) and organization_id = (select private.current_org_id()));
create policy "kitchen_components: staff insert" on public.kitchen_components
  for insert to authenticated with check ((select private.is_staff()) and organization_id = (select private.current_org_id()));
create policy "kitchen_components: staff delete" on public.kitchen_components
  for delete to authenticated using ((select private.is_staff()) and organization_id = (select private.current_org_id()));
