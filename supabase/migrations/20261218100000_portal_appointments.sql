-- Appointment status + a narrow read function for the client portal. Additive only.
-- project_appointments stays staff-only (RLS unchanged); portal clients read dates through
-- public.portal_appointments, which never returns notes, assignee or created_by.

alter table public.project_appointments
  add column if not exists status text not null default 'scheduled'
    check (status in ('scheduled', 'done', 'cancelled'));

create or replace function public.portal_appointments(p_project_id uuid)
returns table (id uuid, kind text, starts_at timestamptz, ends_at timestamptz, status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Clients with an active share, project members and admins; everyone else gets no rows.
  if p_project_id is null
     or not private.can_view_project(p_project_id)
     or not exists (select 1 from public.projects p where p.id = p_project_id and p.deleted_at is null) then
    return;
  end if;

  return query
    select a.id, a.kind, a.starts_at, a.ends_at, a.status
    from public.project_appointments a
    where a.project_id = p_project_id
    order by a.starts_at;
end;
$$;

revoke execute on function public.portal_appointments(uuid) from public, anon;
grant execute on function public.portal_appointments(uuid) to authenticated;
