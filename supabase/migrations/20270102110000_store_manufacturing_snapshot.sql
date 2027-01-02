-- Workshop data is calculated by itself, so the same result must never be stored twice: not on a second visit and not
-- when two people open the same project at once.

-- Stores a snapshot, unless the newest one of the project already holds the same input; returns the id of either.
-- SECURITY INVOKER: the row policies of manufacturing_snapshots decide who may read and insert.
create function public.store_manufacturing_snapshot(p_row jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project uuid := (p_row ->> 'project_id')::uuid;
  v_id uuid;
  v_hash text;
begin
  -- One writer per project until the transaction ends.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('manufacturing_snapshot:' || v_project::text, 0));

  select s.id, s.input_hash into v_id, v_hash
  from public.manufacturing_snapshots s
  where s.project_id = v_project
  order by s.created_at desc
  limit 1;

  if v_hash = p_row ->> 'input_hash' then
    return v_id;
  end if;

  insert into public.manufacturing_snapshots
    (project_id, project_version, input_hash, calculation_version, engine_version, status, error_count, warning_count, settings, result, created_at)
  values
    (v_project, (p_row ->> 'project_version')::integer, p_row ->> 'input_hash', (p_row ->> 'calculation_version')::integer,
     (p_row ->> 'engine_version')::integer, p_row ->> 'status', (p_row ->> 'error_count')::integer, (p_row ->> 'warning_count')::integer,
     p_row -> 'settings', p_row -> 'result',
     -- The time of writing, not of the start of the transaction: a writer that waited for the lock is still the newest.
     pg_catalog.clock_timestamp())
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.store_manufacturing_snapshot(jsonb) from public, anon;
grant execute on function public.store_manufacturing_snapshot(jsonb) to authenticated;
