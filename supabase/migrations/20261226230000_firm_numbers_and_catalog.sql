-- Multi-tenant, part 2: every firm counts its own projects, quotations and production orders from 0001, and a new firm
-- starts with the workshop materials the editor offers.
--
--   * Numbers look the same as before (P26-0001, Q26-0001, PO26-0001). Two firms may now have the same number.
--   * Firms that already have projects go on from the shared sequences, so no number is given out twice.
--   * Prices, price lists and hardware are not copied: they are each firm's own.

-- =============================================================================================== counters

create table private.number_counters (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  prefix          text not null check (prefix in ('P', 'Q', 'PO')),
  last_value      integer not null check (last_value > 0),
  primary key (organization_id, prefix)
);
-- No policies: only the functions below read and write it.
alter table private.number_counters enable row level security;
revoke all on private.number_counters from public, anon, authenticated;

-- The empty defaults keep the columns optional on insert; the triggers below replace them. Set before the sequences are
-- read: this locks the three tables, so nobody takes a number while the counters are copied.
alter table public.projects alter column code set default '';
alter table public.quotations alter column quotation_number set default '';
alter table public.production_orders alter column order_number set default '';

insert into private.number_counters (organization_id, prefix, last_value)
select o.id, s.prefix, s.last_value
from public.organizations o
cross join (
  select 'P' as prefix, last_value, is_called from public.project_code_seq
  union all select 'Q', last_value, is_called from public.quotation_number_seq
  union all select 'PO', last_value, is_called from public.production_order_number_seq
) s
where s.is_called and exists (select 1 from public.projects p where p.organization_id = o.id);

-- The counter row stays locked until the transaction ends, so two users of a firm never get the same number.
create function private.next_number(p_organization_id uuid, p_prefix text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  n text;
begin
  insert into private.number_counters as c (organization_id, prefix, last_value) values (p_organization_id, p_prefix, 1)
  on conflict (organization_id, prefix) do update set last_value = c.last_value + 1
  returning c.last_value::text into n;
  return p_prefix || to_char(now(), 'YY') || '-' || lpad(n, greatest(4, length(n)), '0');
end;
$$;

-- =============================================================================================== numbering triggers

drop sequence public.project_code_seq, public.quotation_number_seq, public.production_order_number_seq;

alter table public.projects drop constraint projects_code_key;
alter table public.projects add constraint projects_organization_code_key unique (organization_id, code);

-- Quotations and orders have no firm column. Their numbers always come from the firm's counter and never change
-- (`quotation_before_update`, `production_order_before_write`), so they stay unique in the firm.
alter table public.quotations drop constraint quotations_number_version_key;
alter table public.quotations add constraint quotations_number_version_key unique (quotation_number, version_number, project_id);
alter table public.production_orders drop constraint production_orders_order_number_key;
alter table public.production_orders add constraint production_orders_order_number_key unique (order_number, project_id);

create function private.assign_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'projects' then
    -- Codes can also be typed in: skip the ones that are taken.
    loop
      new.code := private.next_number(new.organization_id, 'P');
      exit when not exists (select 1 from public.projects p where p.organization_id = new.organization_id and p.code = new.code);
    end loop;
  elsif tg_table_name = 'quotations' then
    new.quotation_number := private.next_number((select p.organization_id from public.projects p where p.id = new.project_id), 'Q');
  else
    new.order_number := private.next_number((select p.organization_id from public.projects p where p.id = new.project_id), 'PO');
  end if;
  return new;
end;
$$;

-- Triggers run in alphabetical order: these come after the ones that set the firm and check the project.
create trigger number_project before insert on public.projects
  for each row when (new.code = '') execute function private.assign_number();
-- A new version keeps the number of the previous one (`quotation_before_insert`).
create trigger quotation_number before insert on public.quotations
  for each row when (new.previous_version_id is null) execute function private.assign_number();
create trigger production_order_number before insert on public.production_orders
  for each row execute function private.assign_number();

-- Same as before, but versions are counted inside the project: another firm may have the same number.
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
    new.version_number := (select max(q.version_number) + 1 from public.quotations q
                           where q.quotation_number = prev.quotation_number and q.project_id = prev.project_id);
  else
    new.version_number := 1;
  end if;
  return new;
end;
$$;

-- =============================================================================================== starting materials

-- A copy of the workshop materials (20261217180000_workshop_materials). Their ids are written in cabinet configurations,
-- so without these rows the cabinets of a new firm have no manufacturing data. Sheet sizes, waste, product codes and
-- prices are left out: every firm fills in its own.
create table private.starter_materials as
select m.id, m.name, m.category, m.thickness_mm, m.has_grain, m.color, m.roughness, m.texture_url
from public.materials m
where m.organization_id = '00000000-0000-4000-8000-000000000001' and m.id like 'punetoria:%';
alter table private.starter_materials add primary key (id);
alter table private.starter_materials enable row level security;
revoke all on private.starter_materials from public, anon, authenticated;

create function private.create_organization_materials()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.materials (organization_id, id, name, category, thickness_mm, has_grain, color, roughness, texture_url)
  select new.id, s.id, s.name, s.category, s.thickness_mm, s.has_grain, s.color, s.roughness, s.texture_url
  from private.starter_materials s;
  return null;
end;
$$;
create trigger create_materials after insert on public.organizations
  for each row execute function private.create_organization_materials();

-- Firms created before this migration that have no materials yet.
insert into public.materials (organization_id, id, name, category, thickness_mm, has_grain, color, roughness, texture_url)
select o.id, s.id, s.name, s.category, s.thickness_mm, s.has_grain, s.color, s.roughness, s.texture_url
from public.organizations o cross join private.starter_materials s
where not exists (select 1 from public.materials m where m.organization_id = o.id);

revoke all on function private.next_number(uuid, text), private.assign_number(), private.create_organization_materials()
  from public, anon, authenticated;
