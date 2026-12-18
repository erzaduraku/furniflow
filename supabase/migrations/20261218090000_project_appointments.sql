-- Project appointments for the calendar: measurements, meetings and agreed installation dates. Additive only.
-- Installations scheduled from a production order stay in public.installations; the calendar reads both,
-- so kind = 'installation' here is only for a date agreed before a production order exists.

create table if not exists public.project_appointments (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  kind        text not null check (kind in ('measurement', 'meeting', 'installation')),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  notes       text check (notes is null or char_length(notes) <= 2000),
  assignee    uuid references public.profiles (id) on delete set null,
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint project_appointments_window check (ends_at > starts_at and ends_at <= starts_at + interval '7 days')
);

create index if not exists project_appointments_starts_idx on public.project_appointments (starts_at);
create index if not exists project_appointments_project_idx on public.project_appointments (project_id, starts_at);
create index if not exists project_appointments_assignee_idx on public.project_appointments (assignee);
create index if not exists project_appointments_created_by_idx on public.project_appointments (created_by);

create or replace trigger set_updated_at before update on public.project_appointments
  for each row execute function private.set_updated_at();
create or replace trigger prevent_parent_change before update on public.project_appointments
  for each row execute function private.prevent_parent_change('project_id');

alter table public.project_appointments enable row level security;
revoke all on public.project_appointments from anon;

-- Staff with access to the project read; project editors (admins, project leads/designers) write.
-- Clients do not read the table: they are told about dates through portal notifications.
create policy "project_appointments: select" on public.project_appointments
  for select to authenticated using (private.can_view_project_internal(project_id));
create policy "project_appointments: editors insert" on public.project_appointments
  for insert to authenticated with check (private.can_edit_project(project_id));
create policy "project_appointments: editors update" on public.project_appointments
  for update to authenticated using (private.can_edit_project(project_id)) with check (private.can_edit_project(project_id));
create policy "project_appointments: editors delete" on public.project_appointments
  for delete to authenticated using (private.can_edit_project(project_id));

-- Notifies the project's clients and the assignee when an appointment is created or its time changes.
create or replace function private.notify_appointment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_when text;
  v_title text;
begin
  if tg_op = 'UPDATE' and new.starts_at is not distinct from old.starts_at and new.ends_at is not distinct from old.ends_at then
    return new;
  end if;
  v_kind := case new.kind when 'measurement' then 'Matja' when 'meeting' then 'Takimi' else 'Montimi' end;
  v_when := to_char(new.starts_at at time zone 'Europe/Belgrade', 'DD.MM.YYYY "ora" HH24:MI');
  v_title := case when tg_op = 'INSERT' then v_kind || ' u caktua: ' || v_when else v_kind || ' u zhvendos: ' || v_when end;
  perform private.notify_project_clients(new.project_id, 'appointment_' || lower(tg_op), v_title, null);
  if new.assignee is not null then
    perform private.notify_user(new.assignee, new.project_id, 'appointment_' || lower(tg_op), v_title, null, '/calendar');
  end if;
  return new;
end;
$$;
revoke all on function private.notify_appointment() from public, anon, authenticated;

create or replace trigger notify_appointment after insert or update of starts_at, ends_at on public.project_appointments
  for each row execute function private.notify_appointment();

-- "Projekt i ri": creates the customer (when p_customer_id is null), the project and the optional
-- measurement appointment in one transaction. SECURITY INVOKER: RLS applies (customers and projects
-- are admin-insert). Returns the new project id.
create or replace function public.start_project(
  p_customer_id uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_project_name text,
  p_project_type text,
  p_site_address text,
  p_measurement_starts_at timestamptz default null,
  p_measurement_minutes integer default 60
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_customer uuid := p_customer_id;
  v_project uuid;
begin
  if v_customer is null then
    insert into public.customers (first_name, last_name, phone, address_line1)
    values (btrim(p_first_name), btrim(p_last_name), nullif(btrim(p_phone), ''), nullif(btrim(p_site_address), ''))
    returning id into v_customer;
  end if;

  insert into public.projects (customer_id, name, project_type, status, site_address)
  values (v_customer, btrim(p_project_name), p_project_type, 'draft', nullif(btrim(p_site_address), ''))
  returning id into v_project;

  insert into public.project_internals (project_id) values (v_project);

  if p_measurement_starts_at is not null then
    insert into public.project_appointments (project_id, kind, starts_at, ends_at, assignee)
    values (
      v_project, 'measurement', p_measurement_starts_at,
      p_measurement_starts_at + make_interval(mins => greatest(15, least(coalesce(p_measurement_minutes, 60), 480))),
      (select auth.uid())
    );
  end if;

  return v_project;
end;
$$;
revoke all on function public.start_project(uuid, text, text, text, text, text, text, timestamptz, integer) from public, anon;
grant execute on function public.start_project(uuid, text, text, text, text, text, text, timestamptz, integer) to authenticated;
