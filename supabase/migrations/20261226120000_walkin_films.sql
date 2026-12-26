-- "Hyr në kuzhinën tënde": one walk-in film per published design version, rendered in the staff browser.

create table public.walkin_films (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects (id) on delete cascade,
  design_version_id uuid not null references public.design_reviews (id) on delete cascade,
  film_path         text not null,  -- .../film.mp4, or .../frames (webp fallback)
  poster_path       text not null,
  stops             jsonb not null check (jsonb_typeof(stops) = 'object'),  -- format, fps, stops with labels
  created_by        uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  is_stale          boolean not null default false,
  constraint walkin_films_version_key unique (design_version_id),
  constraint walkin_films_film_path check (
    film_path in (project_id::text || '/' || design_version_id::text || '/film.mp4',
                  project_id::text || '/' || design_version_id::text || '/frames')),
  constraint walkin_films_poster_path check (
    poster_path = project_id::text || '/' || design_version_id::text || '/poster.webp')
);
create index walkin_films_project_idx on public.walkin_films (project_id);
create index walkin_films_created_by_idx on public.walkin_films (created_by);

alter table public.walkin_films enable row level security;
revoke all on public.walkin_films from anon, authenticated;
grant select, insert, update, delete on public.walkin_films to authenticated;

-- Staff only: clients read through portal_walkin_film().
create policy "walkin_films: staff select" on public.walkin_films
  for select to authenticated using (private.can_view_project_internal(project_id));
create policy "walkin_films: editors insert" on public.walkin_films
  for insert to authenticated with check (
    private.can_edit_project(project_id)
    and exists (select 1 from public.design_reviews r
                where r.id = design_version_id and r.project_id = walkin_films.project_id));
create policy "walkin_films: editors update" on public.walkin_films
  for update to authenticated using (private.can_edit_project(project_id)) with check (
    private.can_edit_project(project_id)
    and exists (select 1 from public.design_reviews r
                where r.id = design_version_id and r.project_id = walkin_films.project_id));
create policy "walkin_films: editors delete" on public.walkin_films
  for delete to authenticated using (private.can_edit_project(project_id));

-- A film is current while its review is not withdrawn and no newer, not withdrawn review exists
-- (restore_approved_design withdraws newer reviews, which makes the approved film current again).
create or replace function private.walkin_review_current(p_review_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.design_reviews mine
    where mine.id = p_review_id and mine.status <> 'superseded'
      and not exists (select 1 from public.design_reviews n
                      where n.project_id = mine.project_id and n.review_number > mine.review_number
                        and n.status <> 'superseded'));
$$;
revoke all on function private.walkin_review_current(uuid) from public, anon, authenticated;

-- is_stale is always computed here. The project lock waits for a publish in progress (it locks the row for update).
create or replace function private.set_walkin_film_stale()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.projects where id = new.project_id for share;
  new.is_stale := not private.walkin_review_current(new.design_version_id);
  return new;
end;
$$;
revoke all on function private.set_walkin_film_stale() from public, anon, authenticated;
create trigger set_stale before insert or update on public.walkin_films
  for each row execute function private.set_walkin_film_stale();

-- A published, withdrawn or restored review re-evaluates the project's films (the trigger above does the work).
create or replace function private.refresh_walkin_films()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.walkin_films set is_stale = is_stale where project_id = new.project_id;
  return new;
end;
$$;
revoke all on function private.refresh_walkin_films() from public, anon, authenticated;
create trigger refresh_walkin_films after insert or update of status on public.design_reviews
  for each row execute function private.refresh_walkin_films();

-- Portal read. The session is the token. Returns storage paths; the Next server signs them (10 min)
-- with the same session, allowed by the storage policy below. No notes, no costs.
create or replace function public.portal_walkin_film(p_project_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('design_version_id', f.design_version_id, 'film_path', f.film_path,
           'poster_path', f.poster_path, 'stops', f.stops, 'review_status', r.status)
  from public.walkin_films f
  join public.design_reviews r on r.id = f.design_version_id
  where f.project_id = p_project_id
    and not f.is_stale
    and (private.has_client_share(p_project_id) or private.can_view_project_internal(p_project_id));
$$;
revoke all on function public.portal_walkin_film(uuid) from public, anon;
grant execute on function public.portal_walkin_film(uuid) to authenticated;

create or replace function private.walkin_object_shared(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.walkin_films f
    where f.project_id = private.uuid_or_null(split_part(p_name, '/', 1))
      and f.design_version_id = private.uuid_or_null(split_part(p_name, '/', 2))
      and not f.is_stale
      and private.has_client_share(f.project_id));
$$;
revoke all on function private.walkin_object_shared(text) from public, anon;
grant execute on function private.walkin_object_shared(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('walkins', 'walkins', false, 4194304, array['video/mp4', 'image/webp'])
on conflict (id) do nothing;

create policy "walkins: staff or shared client select" on storage.objects
  for select to authenticated using (
    bucket_id = 'walkins'
    and (private.can_view_project_internal(private.uuid_or_null(split_part(name, '/', 1)))
         or private.walkin_object_shared(name)));
create policy "walkins: editors insert" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'walkins' and private.can_edit_project(private.uuid_or_null(split_part(name, '/', 1))));
create policy "walkins: editors update" on storage.objects
  for update to authenticated
  using (bucket_id = 'walkins' and private.can_edit_project(private.uuid_or_null(split_part(name, '/', 1))))
  with check (bucket_id = 'walkins' and private.can_edit_project(private.uuid_or_null(split_part(name, '/', 1))));
create policy "walkins: editors delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'walkins' and private.can_edit_project(private.uuid_or_null(split_part(name, '/', 1))));
