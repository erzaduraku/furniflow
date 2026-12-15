-- Customer management: person names, derived display name, search indexes, city filter RPC.
-- Additive only: no columns or rows are removed.

alter table public.customers
  add column if not exists first_name text,
  add column if not exists last_name  text;

-- Backfill existing rows from `name` (first word / remainder).
update public.customers
set first_name = coalesce(first_name, nullif(split_part(btrim(name), ' ', 1), ''), btrim(name)),
    last_name  = coalesce(
      last_name,
      nullif(btrim(substr(btrim(name), char_length(split_part(btrim(name), ' ', 1)) + 1)), ''),
      '-'
    )
where first_name is null or last_name is null;

alter table public.customers
  alter column first_name set not null,
  alter column last_name  set not null,
  alter column created_by set default auth.uid(),
  add constraint customers_first_name_length check (char_length(first_name) between 1 and 100),
  add constraint customers_last_name_length  check (char_length(last_name) between 1 and 100),
  add constraint customers_address_length    check (address_line1 is null or char_length(address_line1) <= 300),
  add constraint customers_city_length       check (city is null or char_length(city) <= 120),
  add constraint customers_notes_length      check (internal_notes is null or char_length(internal_notes) <= 5000);

-- `name` stays the display name used elsewhere, always derived from first/last name.
create or replace function private.set_customer_name()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := left(btrim(new.first_name) || ' ' || btrim(new.last_name), 200);
  return new;
end;
$$;
revoke all on function private.set_customer_name() from public, anon;

drop trigger if exists set_customer_name on public.customers;
create trigger set_customer_name
  before insert or update on public.customers
  for each row execute function private.set_customer_name();

-- Sorting and default listing.
create index if not exists customers_last_first_name_idx
  on public.customers (last_name, first_name) where deleted_at is null;
create index if not exists customers_created_at_idx
  on public.customers (created_at) where deleted_at is null;

-- One active customer per email address (case-insensitive).
create unique index if not exists customers_email_active_key
  on public.customers (lower(email)) where deleted_at is null and email is not null;

-- Distinct cities for the filter, evaluated with the caller's RLS.
create or replace function public.customer_cities()
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct c.city
  from public.customers c
  where c.deleted_at is null and c.city is not null
  order by c.city;
$$;
revoke all on function public.customer_cities() from public, anon;
grant execute on function public.customer_cities() to authenticated;
