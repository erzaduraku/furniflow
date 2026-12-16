-- Fix: private.installation_conflict_check() resolved `new.installation_id` inside a CASE expression, which PL/pgSQL
-- evaluates against the `installations` row too (no such field) → every installation insert failed with 42703.
-- Branch with IF so each table only reads its own column. Behaviour is otherwise unchanged.

create or replace function private.installation_conflict_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  if tg_table_name = 'installations' then
    target := new.id;
  else
    target := new.installation_id;
  end if;
  if private.installation_has_conflict(target) then
    raise exception 'An installation team member is already booked in this time window' using errcode = 'exclusion_violation';
  end if;
  return null;
end;
$$;
revoke all on function private.installation_conflict_check() from public, anon, authenticated;
