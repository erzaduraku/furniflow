-- A production order can only be created once the pre-production check is complete; until now only its start was checked.
create function private.assert_production_ready(p_project_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  latest record;
  reviewed boolean;
begin
  select r.status, r.design_hash, r.decided_at into latest from public.design_reviews r
  where r.project_id = p_project_id and r.status <> 'superseded' order by r.review_number desc limit 1;
  reviewed := found;
  if reviewed and (latest.status <> 'approved' or latest.design_hash <> private.project_design_hash(p_project_id)) then
    raise exception 'A design change is waiting for the client''s approval' using errcode = 'check_violation';
  end if;
  -- An override only counts for the approval it was written after.
  if exists (select 1 from public.preproduction_checks c
             where c.project_id = p_project_id and c.item = 'override'
               and (not reviewed or c.done_at >= latest.decided_at)) then
    return;
  end if;
  if not reviewed
     or (select count(*) from public.preproduction_checks c
         where c.project_id = p_project_id and c.done_at is not null
           and c.item in ('measured', 'appliances', 'installer_plan', 'materials')) < 4
     or not exists (select 1 from public.project_payments p
                    where p.project_id = p_project_id and p.kind = 'deposit' and p.paid_date is not null) then
    raise exception 'The pre-production check is not complete' using errcode = 'check_violation';
  end if;
end;
$$;

create or replace function private.production_start_gate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (old.status <> 'design_approved' or new.status in ('design_approved', 'cancelled')) then
    return new;
  end if;
  perform private.assert_production_ready(new.project_id);
  return new;
end;
$$;

revoke all on function private.assert_production_ready(uuid) from public, anon, authenticated;

create or replace trigger production_start_gate before insert or update of status on public.production_orders
  for each row execute function private.production_start_gate();
