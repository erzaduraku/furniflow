-- The link a client opens without an account (prompt 11, Part 3). The phone signs in anonymously and the link gives that
-- user the client share of one project, so the client rules that already exist decide what it sees. Requires
-- "Anonymous sign-ins" to be enabled in the Supabase dashboard.

-- ============================================================================================ accounts without email

-- An anonymous user has no email address.
alter table public.profiles alter column email drop not null;

-- `is distinct from`: with a nullable email, `<>` would let a non-admin set an address on an empty one.
create or replace function private.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- auth.uid() is null for trusted server-side processes (service role, auth triggers).
  if (select auth.uid()) is not null then
    if new.organization_id is distinct from old.organization_id then
      raise exception 'Not allowed to change the firm of a user' using errcode = 'insufficient_privilege';
    end if;
    if not private.is_admin() and (new.id <> old.id or new.email is distinct from old.email or new.is_active <> old.is_active
       or new.created_at <> old.created_at) then
      raise exception 'Not allowed to change protected profile fields'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;

-- ============================================================================================ links

create table public.project_links (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  -- SHA-256 of the token. The token itself is shown once to the sender and never stored.
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at   timestamptz not null,
  opened_at    timestamptz,
  opened_by    uuid references public.profiles (id) on delete set null,
  -- The share this link created; revoking the link takes it away again.
  share_id     uuid references public.client_shares (id) on delete set null,
  -- The app the sender opened. It does not mean the message was delivered.
  sent_channel text check (sent_channel in ('whatsapp', 'viber', 'sms', 'copy')),
  sent_at      timestamptz,
  revoked_at   timestamptz,
  created_by   uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint project_links_expiry check (expires_at > created_at and expires_at <= created_at + interval '7 days')
);
create index project_links_project_idx on public.project_links (project_id, created_at desc);
create index project_links_opened_by_idx on public.project_links (opened_by);
create index project_links_share_idx on public.project_links (share_id);
create index project_links_created_by_idx on public.project_links (created_by);

alter table public.project_links enable row level security;
revoke all on public.project_links from anon, authenticated;
-- Column grants: who opened a link is written only by open_project_link.
grant select on public.project_links to authenticated;
grant insert (project_id, token_hash, expires_at) on public.project_links to authenticated;
grant update (sent_channel, revoked_at) on public.project_links to authenticated;

create policy "project_links: staff select" on public.project_links
  for select to authenticated using (private.can_view_project_internal(project_id));
-- Admins only: whoever makes a link can open it and answer as the client (accept the offer, approve the design).
create policy "project_links: admin insert" on public.project_links
  for insert to authenticated with check (private.is_project_admin(project_id));
create policy "project_links: admin update" on public.project_links
  for update to authenticated using (private.is_project_admin(project_id)) with check (private.is_project_admin(project_id));
create policy "project_links: own firm" on public.project_links as restrictive for all to authenticated
  using (project_id in (select private.org_project_ids()))
  with check (project_id in (select private.org_project_ids()));

-- A revoked link stays revoked, and revoking it ends the access it gave. SECURITY DEFINER: shares are admin-only.
create function private.project_link_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'This link was already revoked' using errcode = 'check_violation';
  end if;
  if old.revoked_at is null and new.revoked_at is not null then
    new.revoked_at := now();
    update public.client_shares set revoked_at = now() where id = new.share_id and revoked_at is null;
  end if;
  if new.sent_channel is distinct from old.sent_channel then
    new.sent_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.project_link_guard() from public, anon, authenticated;

create trigger set_updated_at before update on public.project_links
  for each row execute function private.set_updated_at();
create trigger project_link_guard before update on public.project_links
  for each row execute function private.project_link_guard();
create trigger audit_row after insert or update or delete on public.project_links
  for each row execute function private.audit_row();

-- ============================================================================================ opening a link

-- Asked before the phone signs in, so that a dead link creates no user. Says nothing about the project.
create function public.check_project_link(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_links l join public.projects p on p.id = l.project_id
    where l.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
      and l.revoked_at is null and l.opened_at is null and l.expires_at > now() and p.deleted_at is null
  );
$$;
revoke all on function public.check_project_link(text) from public;
grant execute on function public.check_project_link(text) to anon, authenticated;

-- The client taps "Hap kuzhinën": the link is used up and the signed-in user (anonymous, or a client with an account)
-- receives the project share. Whoever opened it may tap it again; for everyone else a used link is dead.
create function public.open_project_link(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  link public.project_links%rowtype;
  customer_name text;
  client_role uuid;
  new_share uuid;
begin
  if uid is null then
    raise exception 'Sign in to open the link' using errcode = '42501';
  end if;
  -- Staff keep their session and do not use up the client's link.
  if private.user_has_role(uid, array['admin', 'employee']) then
    raise exception 'Staff accounts cannot open client links' using errcode = '42501';
  end if;

  select * into link from public.project_links
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  for update;
  if not found or link.revoked_at is not null
     or not exists (select 1 from public.projects p where p.id = link.project_id and p.deleted_at is null) then
    raise exception 'This link is not valid' using errcode = 'P0002';
  end if;

  if link.opened_at is not null then
    if link.opened_by = uid and exists (
      select 1 from public.client_shares cs
      where cs.project_id = link.project_id and cs.client_id = uid and cs.revoked_at is null
        and (cs.expires_at is null or cs.expires_at > now())
    ) then
      return link.project_id;
    end if;
    raise exception 'This link is not valid' using errcode = 'P0002';
  end if;
  if link.expires_at <= now() then
    raise exception 'This link is not valid' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.profiles p where p.id = uid and p.is_active) then
    raise exception 'This account is not active' using errcode = '42501';
  end if;

  if not private.user_has_role(uid, array['client']) then
    select r.id into client_role from public.roles r where r.key = 'client';
    insert into public.user_roles (user_id, role_id, assigned_by) values (uid, client_role, link.created_by);
  end if;

  -- A share the user already has stays as it is, and revoking this link will not take it away.
  if not exists (
    select 1 from public.client_shares cs
    where cs.project_id = link.project_id and cs.client_id = uid and cs.revoked_at is null
      and (cs.expires_at is null or cs.expires_at > now())
  ) then
    update public.client_shares set revoked_at = now()
    where project_id = link.project_id and client_id = uid and revoked_at is null;
    insert into public.client_shares (project_id, client_id, permission, shared_by)
    values (link.project_id, uid, 'comment', link.created_by)
    returning id into new_share;
  end if;

  -- A phone without an account is shown to staff under the customer's name.
  select left(c.name, 200) into customer_name
  from public.projects p join public.customers c on c.id = p.customer_id
  where p.id = link.project_id;
  update public.profiles set full_name = customer_name where id = uid and email is null and full_name is null;

  update public.project_links set opened_at = now(), opened_by = uid, share_id = new_share where id = link.id;
  return link.project_id;
end;
$$;
revoke all on function public.open_project_link(text) from public, anon;
grant execute on function public.open_project_link(text) to authenticated;
