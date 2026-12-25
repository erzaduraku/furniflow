-- Space used on the Supabase Free plan (Cilësimet → "Hapësira"): database size and file storage size in bytes.
-- Admin-only: everyone else gets an error, never numbers.

create or replace function public.admin_space_usage()
returns table (database_bytes bigint, storage_bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return query
  select
    pg_catalog.pg_database_size(pg_catalog.current_database())::bigint,
    coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o), 0)::bigint;
end;
$$;

revoke execute on function public.admin_space_usage() from public, anon;
grant execute on function public.admin_space_usage() to authenticated;
