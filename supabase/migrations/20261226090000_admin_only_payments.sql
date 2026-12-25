-- Client payments are admin data, like quotations. Other staff only learn whether the deposit is in.

drop policy if exists "project_payments: staff select" on public.project_payments;
drop policy if exists "project_payments: editors insert" on public.project_payments;
drop policy if exists "project_payments: editors update" on public.project_payments;
drop policy if exists "project_payments: editors delete" on public.project_payments;

create policy "project_payments: admins select" on public.project_payments
  for select to authenticated using ((select private.is_admin()));
create policy "project_payments: admins insert" on public.project_payments
  for insert to authenticated with check ((select private.is_admin()));
create policy "project_payments: admins update" on public.project_payments
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "project_payments: admins delete" on public.project_payments
  for delete to authenticated using ((select private.is_admin()));

-- A paid instalment has an amount above zero.
alter table public.project_payments drop constraint if exists project_payments_paid;
alter table public.project_payments add constraint project_payments_paid
  check (paid_date is null or (coalesce(amount, 0) > 0 and method is not null));

-- The date the deposit was paid (null = not paid), without any amount.
create or replace function public.project_deposit_paid_on(p_project_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select p.paid_date from public.project_payments p
  where p.project_id = p_project_id and p.kind = 'deposit' and private.can_view_project_internal(p_project_id);
$$;
revoke all on function public.project_deposit_paid_on(uuid) from public, anon;
grant execute on function public.project_deposit_paid_on(uuid) to authenticated;
