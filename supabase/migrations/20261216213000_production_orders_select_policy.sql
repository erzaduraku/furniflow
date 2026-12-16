-- Fix: the production_orders select policy looked the row up by id (private.can_view_production_order), which cannot see
-- a row inserted in the same statement, so `insert ... returning` by a project lead/designer failed RLS. The policy now
-- checks the row's own columns; task/installation assignments are still looked up by order id. Same access as before.

create or replace function private.has_production_assignment(target_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.production_tasks t where t.production_order_id = target_order_id and t.assigned_to = (select auth.uid()))
      or exists (select 1 from public.installations i join public.installation_team it on it.installation_id = i.id
                 where i.production_order_id = target_order_id and it.user_id = (select auth.uid()));
$$;
revoke all on function private.has_production_assignment(uuid) from public, anon;
grant execute on function private.has_production_assignment(uuid) to authenticated;

drop policy if exists "production_orders: staff select" on public.production_orders;
create policy "production_orders: staff select" on public.production_orders
  for select to authenticated
  using (
    (select private.is_staff()) and (
      (select private.is_admin())
      or private.is_project_member(project_id)
      or assigned_to = (select auth.uid())
      or private.has_production_assignment(id)
    )
  );
