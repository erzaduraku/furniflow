-- Client portal: invitations, published design reviews (exact, immutable versions of the canonical design), client
-- approvals, change requests, client quotation responses, in-app notifications and the client timeline.
--
-- Additive except for one tightening: clients no longer read the live design tables (rooms, walls, openings,
-- obstacles, furniture, countertops) or unpublished project versions. They see only what staff published for review.
-- No data is deleted.

-- ============================================================================================ helpers

-- Staff with access to the project (admins and project members). Clients never pass this check.
create or replace function private.can_view_project_internal(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select private.is_admin() or private.is_project_member(target_project_id); $$;

create or replace function private.uuid_or_null(value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return value::uuid;
exception when others then
  return null;
end;
$$;

-- The canonical design of a project as one JSON document: rooms (not archived) with walls, openings, obstacles,
-- placed furniture and countertops. Only the columns the 2D/3D viewers need; no notes, no timestamps, no costs.
-- Arrays are ordered so the same design always produces the same text (used for the design hash).
create or replace function private.project_design_snapshot(target_project_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'format', 1,
    'rooms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'room', jsonb_build_object('id', r.id, 'project_id', r.project_id, 'name', r.name, 'room_type', r.room_type,
                                   'ceiling_height_mm', r.ceiling_height_mm),
        'walls', coalesce((
          select jsonb_agg(jsonb_build_object('id', w.id, 'sequence', w.sequence, 'name', w.name,
                   'start_x_mm', w.start_x_mm, 'start_y_mm', w.start_y_mm, 'end_x_mm', w.end_x_mm, 'end_y_mm', w.end_y_mm,
                   'thickness_mm', w.thickness_mm, 'height_mm', w.height_mm) order by w.sequence)
          from public.walls w where w.room_id = r.id), '[]'::jsonb),
        'openings', coalesce((
          select jsonb_agg(jsonb_build_object('id', o.id, 'wall_id', o.wall_id, 'opening_type', o.opening_type,
                   'offset_mm', o.offset_mm, 'width_mm', o.width_mm, 'height_mm', o.height_mm,
                   'sill_height_mm', o.sill_height_mm, 'swing', o.swing, 'properties', o.properties) order by o.id)
          from public.room_openings o join public.walls w on w.id = o.wall_id where w.room_id = r.id), '[]'::jsonb),
        'obstacles', coalesce((
          select jsonb_agg(jsonb_build_object('id', ob.id, 'wall_id', ob.wall_id, 'obstacle_type', ob.obstacle_type,
                   'label', ob.label, 'x_mm', ob.x_mm, 'y_mm', ob.y_mm, 'z_mm', ob.z_mm, 'width_mm', ob.width_mm,
                   'depth_mm', ob.depth_mm, 'height_mm', ob.height_mm, 'rotation_deg', ob.rotation_deg) order by ob.id)
          from public.room_obstacles ob where ob.room_id = r.id), '[]'::jsonb),
        'furniture', coalesce((
          select jsonb_agg(jsonb_build_object('id', f.id, 'project_id', f.project_id, 'room_id', f.room_id, 'name', f.name,
                   'category', f.category, 'cabinet_type', f.cabinet_type, 'width_mm', f.width_mm, 'height_mm', f.height_mm,
                   'depth_mm', f.depth_mm, 'config', f.config, 'engine_version', f.engine_version,
                   'position_x_mm', f.position_x_mm, 'position_y_mm', f.position_y_mm, 'elevation_mm', f.elevation_mm,
                   'rotation_deg', f.rotation_deg, 'allow_overlap', f.allow_overlap) order by f.sort_order, f.id)
          from public.furniture_items f where f.room_id = r.id and f.position_x_mm is not null), '[]'::jsonb),
        'countertops', coalesce((
          select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'position_x_mm', c.position_x_mm,
                   'position_y_mm', c.position_y_mm, 'elevation_mm', c.elevation_mm, 'rotation_deg', c.rotation_deg,
                   'length_mm', c.length_mm, 'depth_mm', c.depth_mm, 'thickness_mm', c.thickness_mm,
                   'overhang_front_mm', c.overhang_front_mm, 'overhang_back_mm', c.overhang_back_mm,
                   'overhang_left_mm', c.overhang_left_mm, 'overhang_right_mm', c.overhang_right_mm,
                   'material_id', c.material_id, 'cabinet_ids', c.cabinet_ids) order by c.sort_order, c.id)
          from public.countertops c where c.room_id = r.id), '[]'::jsonb)
      ) order by r.sort_order, r.id)
      from public.rooms r where r.project_id = target_project_id and r.deleted_at is null
    ), '[]'::jsonb)
  );
$$;

create or replace function private.project_design_hash(target_project_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$ select md5(private.project_design_snapshot(target_project_id)::text); $$;

revoke all on function private.can_view_project_internal(uuid) from public, anon;
grant execute on function private.can_view_project_internal(uuid) to authenticated;
revoke all on function private.uuid_or_null(text) from public, anon;
grant execute on function private.uuid_or_null(text) to authenticated;
revoke all on function private.project_design_snapshot(uuid) from public, anon, authenticated;
revoke all on function private.project_design_hash(uuid) from public, anon, authenticated;

-- ============================================================================================ notifications

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  type       text not null check (char_length(type) between 1 and 60),
  title      text not null check (char_length(title) between 1 and 200),
  body       text check (char_length(body) <= 1000),
  -- Same-origin relative links only.
  link       text check (link is null or (char_length(link) <= 500 and link ~ '^/[^/\\]')),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread_idx on public.notifications (user_id) where read_at is null;
create index if not exists notifications_project_idx on public.notifications (project_id);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon;

create policy "notifications: select own" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications: update own" on public.notifications
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- No insert/delete policies: rows are written by SECURITY DEFINER functions only.

-- Users may only mark their own notifications read or unread.
create or replace function private.notification_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - 'read_at') is distinct from (to_jsonb(old) - 'read_at') then
    raise exception 'Only the read state of a notification can be changed' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
create or replace trigger notification_guard before update on public.notifications
  for each row execute function private.notification_guard();

create or replace function private.notify_user(target_user uuid, target_project uuid, n_type text, n_title text, n_body text, n_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, project_id, type, title, body, link)
  select target_user, target_project, n_type, left(n_title, 200), left(n_body, 1000), n_link
  from public.profiles p
  where p.id = target_user and p.is_active and target_user is distinct from (select auth.uid());
$$;

-- Every client with an active share on the project (the acting user excluded).
create or replace function private.notify_project_clients(target_project uuid, n_type text, n_title text, n_body text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, project_id, type, title, body, link)
  select distinct cs.client_id, target_project, n_type, left(n_title, 200), left(n_body, 1000), '/portal/projects/' || target_project
  from public.client_shares cs
  join public.profiles p on p.id = cs.client_id
  where cs.project_id = target_project
    and cs.revoked_at is null
    and (cs.expires_at is null or cs.expires_at > now())
    and p.is_active
    and cs.client_id is distinct from (select auth.uid());
$$;

-- Project leads/designers and admins (the acting user excluded). `admins_only` for quotation matters.
create or replace function private.notify_project_staff(target_project uuid, n_type text, n_title text, n_body text, admins_only boolean default false)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, project_id, type, title, body, link)
  select distinct u.user_id, target_project, n_type, left(n_title, 200), left(n_body, 1000), '/projects/' || target_project || '/client'
  from (
    select pm.user_id from public.project_members pm
    where pm.project_id = target_project and pm.member_role in ('lead', 'designer') and not admins_only
    union
    select ur.user_id from public.user_roles ur join public.roles r on r.id = ur.role_id where r.key = 'admin'
  ) u
  join public.profiles p on p.id = u.user_id
  where p.is_active and u.user_id is distinct from (select auth.uid());
$$;

revoke all on function private.notification_guard() from public, anon, authenticated;
revoke all on function private.notify_user(uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function private.notify_project_clients(uuid, text, text, text) from public, anon, authenticated;
revoke all on function private.notify_project_staff(uuid, text, text, text, boolean) from public, anon, authenticated;

-- ============================================================================================ invitations

create table if not exists public.project_invitations (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  email       text not null check (char_length(email) <= 320 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- SHA-256 of the token. The token itself is shown once to the inviting admin and never stored.
  token_hash  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at  timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null,
  revoked_at  timestamptz,
  revoked_by  uuid references public.profiles (id) on delete set null,
  created_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint project_invitations_expiry check (expires_at > created_at and expires_at <= created_at + interval '30 days'),
  constraint project_invitations_single_outcome check (accepted_at is null or revoked_at is null)
);
create index if not exists project_invitations_project_idx on public.project_invitations (project_id, created_at desc);
create index if not exists project_invitations_created_by_idx on public.project_invitations (created_by);
create index if not exists project_invitations_accepted_by_idx on public.project_invitations (accepted_by);
create index if not exists project_invitations_revoked_by_idx on public.project_invitations (revoked_by);

alter table public.project_invitations enable row level security;
revoke all on public.project_invitations from anon;

create policy "project_invitations: admins select" on public.project_invitations
  for select to authenticated using ((select private.is_admin()));
create policy "project_invitations: admins insert" on public.project_invitations
  for insert to authenticated
  with check ((select private.is_admin()) and created_by = (select auth.uid()) and accepted_at is null and revoked_at is null);
create policy "project_invitations: admins update" on public.project_invitations
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- Pending invitations may only be revoked; nothing else changes after creation (acceptance runs in the RPC below).
create or replace function private.project_invitation_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - array['revoked_at', 'revoked_by', 'accepted_at', 'accepted_by', 'updated_at'])
     is distinct from (to_jsonb(old) - array['revoked_at', 'revoked_by', 'accepted_at', 'accepted_by', 'updated_at']) then
    raise exception 'Invitations cannot be edited; revoke it and create a new one' using errcode = 'check_violation';
  end if;
  if old.accepted_at is not null or old.revoked_at is not null then
    raise exception 'This invitation was already used or revoked' using errcode = 'check_violation';
  end if;
  if new.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    new.revoked_by := (select auth.uid());
  end if;
  return new;
end;
$$;
revoke all on function private.project_invitation_guard() from public, anon, authenticated;

create or replace trigger set_updated_at before update on public.project_invitations
  for each row execute function private.set_updated_at();
create or replace trigger project_invitation_guard before update on public.project_invitations
  for each row execute function private.project_invitation_guard();
create or replace trigger audit_row after insert or update or delete on public.project_invitations
  for each row execute function private.audit_row();

-- Accepts an invitation for the signed-in user: the token must be valid, pending, unexpired and issued to the user's
-- (confirmed) email address. Creates the client share and marks the invitation used, in one transaction.
-- A confirmed account without any role receives the client role; staff accounts cannot accept invitations.
create or replace function public.accept_project_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  inv public.project_invitations%rowtype;
  user_email text;
  confirmed timestamptz;
  client_role uuid;
begin
  if uid is null then
    raise exception 'Sign in to accept the invitation' using errcode = '42501';
  end if;
  if p_token is null or char_length(p_token) not between 20 and 200 then
    raise exception 'This invitation link is not valid' using errcode = 'P0002';
  end if;

  select * into inv from public.project_invitations
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;
  if not found then
    raise exception 'This invitation link is not valid' using errcode = 'P0002';
  end if;
  if inv.revoked_at is not null then
    raise exception 'This invitation was revoked' using errcode = '22023';
  end if;
  if inv.accepted_at is not null then
    raise exception 'This invitation was already used' using errcode = '22023';
  end if;
  if inv.expires_at <= now() then
    raise exception 'This invitation has expired' using errcode = '22023';
  end if;
  if not exists (select 1 from public.projects p where p.id = inv.project_id and p.deleted_at is null) then
    raise exception 'This invitation link is not valid' using errcode = 'P0002';
  end if;

  select p.email into user_email from public.profiles p where p.id = uid and p.is_active;
  select u.email_confirmed_at into confirmed from auth.users u where u.id = uid;
  if user_email is null or lower(user_email) <> lower(inv.email) or confirmed is null then
    raise exception 'This invitation was issued to a different email address' using errcode = '42501';
  end if;
  if private.user_has_role(uid, array['admin', 'employee']) then
    raise exception 'Staff accounts cannot accept client invitations' using errcode = '42501';
  end if;
  if not private.user_has_role(uid, array['client']) then
    select r.id into client_role from public.roles r where r.key = 'client';
    insert into public.user_roles (user_id, role_id, assigned_by) values (uid, client_role, inv.created_by);
  end if;

  if not exists (
    select 1 from public.client_shares cs
    where cs.project_id = inv.project_id and cs.client_id = uid and cs.revoked_at is null
      and (cs.expires_at is null or cs.expires_at > now())
  ) then
    -- An expired (not revoked) share would block the partial unique index: close it first.
    update public.client_shares set revoked_at = now()
    where project_id = inv.project_id and client_id = uid and revoked_at is null;
    insert into public.client_shares (project_id, client_id, permission, shared_by)
    values (inv.project_id, uid, 'comment', inv.created_by);
  end if;

  update public.project_invitations set accepted_at = now(), accepted_by = uid where id = inv.id;
  return inv.project_id;
end;
$$;
revoke all on function public.accept_project_invitation(text) from public, anon;
grant execute on function public.accept_project_invitation(text) to authenticated;

-- ============================================================================================ design reviews

-- A published, reviewable version of the canonical design. The snapshot is computed by the database from the live
-- design tables at publish time; nobody can supply or edit it.
create table if not exists public.design_reviews (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references public.projects (id) on delete cascade,
  review_number      integer not null check (review_number > 0),
  project_version_id uuid not null references public.project_versions (id),
  quotation_id       uuid references public.quotations (id),
  design_snapshot    jsonb not null check (jsonb_typeof(design_snapshot) = 'object'),
  design_hash        text not null check (design_hash ~ '^[0-9a-f]{32}$'),
  message            text check (char_length(message) <= 2000),
  status             text not null default 'awaiting_approval'
                     check (status in ('awaiting_approval', 'approved', 'changes_requested', 'rejected', 'superseded')),
  decided_at         timestamptz,
  published_by       uuid references public.profiles (id) on delete set null,
  published_at       timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint design_reviews_project_number_key unique (project_id, review_number)
);
create index if not exists design_reviews_version_idx on public.design_reviews (project_version_id);
create index if not exists design_reviews_quotation_idx on public.design_reviews (quotation_id);
create index if not exists design_reviews_published_by_idx on public.design_reviews (published_by);
create index if not exists design_reviews_awaiting_idx on public.design_reviews (project_id) where status = 'awaiting_approval';

alter table public.design_reviews enable row level security;
revoke all on public.design_reviews from anon;

create policy "design_reviews: staff or shared clients select" on public.design_reviews
  for select to authenticated
  using (private.can_view_project_internal(project_id) or private.has_client_share(project_id));
-- No write policies: publish_design_review / decide_design_review only.

-- Not audited row by row: the snapshot would be copied into audit_logs on every status change. The rows themselves are
-- immutable apart from status/decided_at, and every decision is kept in design_approvals (audited).
create or replace trigger set_updated_at before update on public.design_reviews
  for each row execute function private.set_updated_at();

create table if not exists public.design_approvals (
  id                 uuid primary key default gen_random_uuid(),
  design_review_id   uuid not null references public.design_reviews (id),
  project_id         uuid not null references public.projects (id) on delete cascade,
  project_version_id uuid not null references public.project_versions (id),
  quotation_id       uuid references public.quotations (id),
  -- The client the decision belongs to, and who recorded it (the client, or staff on the client's behalf).
  client_id          uuid references public.profiles (id) on delete set null,
  recorded_by        uuid references public.profiles (id) on delete set null,
  decision           text not null check (decision in ('approved', 'changes_requested', 'rejected')),
  comment            text check (char_length(comment) <= 2000),
  design_hash        text not null check (design_hash ~ '^[0-9a-f]{32}$'),
  created_at         timestamptz not null default now()
);
create index if not exists design_approvals_review_idx on public.design_approvals (design_review_id);
create index if not exists design_approvals_project_idx on public.design_approvals (project_id, created_at desc);
create index if not exists design_approvals_version_idx on public.design_approvals (project_version_id);
create index if not exists design_approvals_quotation_idx on public.design_approvals (quotation_id);
create index if not exists design_approvals_client_idx on public.design_approvals (client_id);
create index if not exists design_approvals_recorded_by_idx on public.design_approvals (recorded_by);

alter table public.design_approvals enable row level security;
revoke all on public.design_approvals from anon;

create policy "design_approvals: staff or shared clients select" on public.design_approvals
  for select to authenticated
  using (private.can_view_project_internal(project_id) or private.has_client_share(project_id));
-- Append-only history: no update/delete policies, inserts through decide_design_review only.

create or replace trigger audit_row after insert or update or delete on public.design_approvals
  for each row execute function private.audit_row();

-- Publishes the current design for client review: snapshot + hash computed here, a new project version is recorded,
-- any review still awaiting a decision is superseded, the project moves to "waiting for client approval".
create or replace function public.publish_design_review(p_project_id uuid, p_quotation_id uuid default null, p_message text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  proj record;
  snap jsonb;
  next_review integer;
  next_version integer;
  version_id uuid;
  review_id uuid;
  q record;
begin
  if not private.can_edit_project(p_project_id) then
    raise exception 'You cannot publish this project' using errcode = '42501';
  end if;
  select p.id, p.code, p.name, p.description, p.project_type, p.status, p.customer_id, p.assigned_to, p.site_address, p.deleted_at
    into proj from public.projects p where p.id = p_project_id for update;
  if not found or proj.deleted_at is not null then
    raise exception 'Unknown or archived project' using errcode = 'P0002';
  end if;
  if proj.status not in ('draft', 'designing', 'waiting_for_client_approval', 'approved') then
    raise exception 'The project is past the design stage' using errcode = '22023';
  end if;
  if p_message is not null and char_length(p_message) > 2000 then
    raise exception 'The message is too long' using errcode = '22001';
  end if;

  snap := private.project_design_snapshot(p_project_id);
  if jsonb_array_length(snap -> 'rooms') = 0 then
    raise exception 'The project has no room design to publish' using errcode = '22023';
  end if;

  if p_quotation_id is not null then
    select qq.project_id, qq.status, qq.shared_with_client, qq.superseded_at, qq.archived_at into q
    from public.quotations qq where qq.id = p_quotation_id;
    if not found or q.project_id <> p_project_id or not q.shared_with_client or q.superseded_at is not null
       or q.archived_at is not null or q.status not in ('sent', 'viewed', 'accepted') then
      raise exception 'Only the latest quotation of this project that is shared with the client can be attached' using errcode = '22023';
    end if;
  end if;

  update public.design_reviews set status = 'superseded', decided_at = now()
  where project_id = p_project_id and status = 'awaiting_approval';

  select coalesce(max(r.review_number), 0) + 1 into next_review from public.design_reviews r where r.project_id = p_project_id;
  select coalesce(max(v.version_number), 0) + 1 into next_version from public.project_versions v where v.project_id = p_project_id;

  insert into public.project_versions (project_id, version_number, label, notes, snapshot, created_by)
  values (p_project_id, next_version, format('Design version %s published for client review', next_review), p_message,
    jsonb_build_object('code', proj.code, 'name', proj.name, 'description', proj.description, 'project_type', proj.project_type,
      'status', proj.status, 'customer_id', proj.customer_id, 'assigned_to', proj.assigned_to, 'site_address', proj.site_address,
      'design_review', next_review, 'design_hash', md5(snap::text)),
    (select auth.uid()))
  returning id into version_id;

  insert into public.design_reviews (project_id, review_number, project_version_id, quotation_id, design_snapshot, design_hash, message, published_by)
  values (p_project_id, next_review, version_id, p_quotation_id, snap, md5(snap::text), p_message, (select auth.uid()))
  returning id into review_id;

  -- Walk the status workflow to "waiting for client approval" (each step is recorded as usual).
  if proj.status = 'draft' then
    update public.projects set status = 'designing' where id = p_project_id;
    proj.status := 'designing';
  elsif proj.status = 'approved' then
    update public.projects set status = 'designing' where id = p_project_id;
    proj.status := 'designing';
  end if;
  if proj.status = 'designing' then
    update public.projects set status = 'waiting_for_client_approval' where id = p_project_id;
  end if;

  perform private.notify_project_clients(p_project_id, 'design_review_published',
    format('New design version for %s', proj.name),
    format('Design version %s is ready for your review and approval.', next_review));
  return review_id;
end;
$$;
revoke all on function public.publish_design_review(uuid, uuid, text) from public, anon;
grant execute on function public.publish_design_review(uuid, uuid, text) to authenticated;

-- Records a decision on the review awaiting approval. Clients decide for themselves; project editors may record a
-- decision on behalf of a client with an active share (p_on_behalf_of), e.g. after a meeting.
create or replace function public.decide_design_review(p_review_id uuid, p_decision text, p_comment text default null, p_on_behalf_of uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  rev public.design_reviews%rowtype;
  decider uuid;
  approval_id uuid;
  project_name text;
  project_status text;
begin
  if p_decision not in ('approved', 'changes_requested', 'rejected') then
    raise exception 'Unknown decision' using errcode = '22023';
  end if;
  if p_comment is not null and char_length(p_comment) > 2000 then
    raise exception 'The comment is too long' using errcode = '22001';
  end if;
  if p_decision <> 'approved' and coalesce(btrim(p_comment), '') = '' then
    raise exception 'Please describe what should change' using errcode = '22023';
  end if;

  select * into rev from public.design_reviews where id = p_review_id for update;
  if not found then
    raise exception 'Unknown design version' using errcode = 'P0002';
  end if;

  if p_on_behalf_of is null then
    if not private.has_client_share(rev.project_id) then
      raise exception 'You cannot decide on this design' using errcode = '42501';
    end if;
    decider := uid;
  else
    if not private.can_edit_project(rev.project_id) then
      raise exception 'You cannot record decisions for this project' using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.client_shares cs where cs.project_id = rev.project_id and cs.client_id = p_on_behalf_of
        and cs.revoked_at is null and (cs.expires_at is null or cs.expires_at > now())
    ) then
      raise exception 'The project is not shared with this client' using errcode = '22023';
    end if;
    decider := p_on_behalf_of;
  end if;

  if rev.status <> 'awaiting_approval' then
    raise exception 'This design version is no longer awaiting a decision' using errcode = '55000';
  end if;

  insert into public.design_approvals (design_review_id, project_id, project_version_id, quotation_id, client_id, recorded_by,
    decision, comment, design_hash)
  values (rev.id, rev.project_id, rev.project_version_id, rev.quotation_id, decider, uid, p_decision, nullif(btrim(p_comment), ''),
    rev.design_hash)
  returning id into approval_id;

  update public.design_reviews set status = p_decision, decided_at = now() where id = rev.id;

  select p.name, p.status into project_name, project_status from public.projects p where p.id = rev.project_id;
  if project_status = 'waiting_for_client_approval' then
    update public.projects set status = case when p_decision = 'approved' then 'approved' else 'designing' end
    where id = rev.project_id;
  end if;

  perform private.notify_project_staff(rev.project_id, 'design_decision',
    format('Design version %s of %s: %s', rev.review_number, project_name, replace(p_decision, '_', ' ')),
    coalesce(left(p_comment, 300), 'No comment.'));
  if p_on_behalf_of is not null then
    perform private.notify_user(decider, rev.project_id, 'design_decision',
      format('Your decision on design version %s was recorded', rev.review_number), replace(p_decision, '_', ' '),
      '/portal/projects/' || rev.project_id);
  end if;
  return approval_id;
end;
$$;
revoke all on function public.decide_design_review(uuid, text, text, uuid) from public, anon;
grant execute on function public.decide_design_review(uuid, text, text, uuid) to authenticated;

-- Review state for staff screens: is the live design still the one that was published / approved?
create or replace function public.project_design_state(p_project_id uuid)
returns table (current_hash text, latest_review_id uuid, latest_review_number integer, latest_status text, latest_hash text,
               design_changed boolean, approval_current boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with cur as (select private.project_design_hash(p_project_id) as h),
  latest as (
    select r.id, r.review_number, r.status, r.design_hash from public.design_reviews r
    where r.project_id = p_project_id order by r.review_number desc limit 1
  )
  select cur.h, latest.id, latest.review_number, latest.status, latest.design_hash,
         latest.design_hash is not null and latest.design_hash <> cur.h,
         coalesce(latest.status = 'approved' and latest.design_hash = cur.h, false)
  from cur left join latest on true
  where private.can_view_project_internal(p_project_id);
$$;
revoke all on function public.project_design_state(uuid) from public, anon;
grant execute on function public.project_design_state(uuid) to authenticated;

-- Production may not start from an outdated or unapproved design once the project uses design reviews.
create or replace function private.production_requires_current_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest record;
begin
  select r.status, r.design_hash into latest from public.design_reviews r
  where r.project_id = new.project_id order by r.review_number desc limit 1;
  if found then
    if latest.status <> 'approved' then
      raise exception 'The latest design version has not been approved by the client' using errcode = 'check_violation';
    end if;
    if latest.design_hash <> private.project_design_hash(new.project_id) then
      raise exception 'The design changed after the client approved it; publish a new version for approval' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.production_requires_current_approval() from public, anon, authenticated;
create or replace trigger production_requires_current_approval before insert on public.production_orders
  for each row execute function private.production_requires_current_approval();

-- ============================================================================================ change requests

create table if not exists public.change_requests (
  id                    uuid primary key default gen_random_uuid(),
  project_id            uuid not null references public.projects (id) on delete cascade,
  design_review_id      uuid references public.design_reviews (id),
  project_version_id    uuid references public.project_versions (id),
  category              text not null check (category in ('room_dimensions', 'furniture_dimensions', 'cabinet_configuration',
                          'materials', 'colors', 'handles_accessories', 'furniture_placement', 'other')),
  title                 text not null check (char_length(btrim(title)) between 1 and 200),
  description           text not null check (char_length(btrim(description)) between 1 and 5000),
  reference_image_path  text check (char_length(reference_image_path) <= 500),
  status                text not null default 'submitted' check (status in ('submitted', 'under_review', 'in_progress',
                          'waiting_for_client', 'resolved', 'rejected', 'cancelled')),
  -- Visible to the client.
  response              text check (char_length(response) <= 5000),
  responded_by          uuid references public.profiles (id) on delete set null,
  responded_at          timestamptz,
  client_reply          text check (char_length(client_reply) <= 5000),
  resolved_in_review_id uuid references public.design_reviews (id),
  created_by            uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists change_requests_project_idx on public.change_requests (project_id, created_at desc);
create index if not exists change_requests_open_idx on public.change_requests (project_id)
  where status in ('submitted', 'under_review', 'in_progress', 'waiting_for_client');
create index if not exists change_requests_review_idx on public.change_requests (design_review_id);
create index if not exists change_requests_version_idx on public.change_requests (project_version_id);
create index if not exists change_requests_resolved_review_idx on public.change_requests (resolved_in_review_id);
create index if not exists change_requests_created_by_idx on public.change_requests (created_by);
create index if not exists change_requests_responded_by_idx on public.change_requests (responded_by);

alter table public.change_requests enable row level security;
revoke all on public.change_requests from anon;

create policy "change_requests: staff or shared clients select" on public.change_requests
  for select to authenticated
  using (private.can_view_project_internal(project_id) or private.has_client_share(project_id));
create policy "change_requests: clients or editors insert" on public.change_requests
  for insert to authenticated
  with check (created_by = (select auth.uid()) and (private.has_client_share(project_id) or private.can_edit_project(project_id)));
create policy "change_requests: own clients or editors update" on public.change_requests
  for update to authenticated
  using ((private.has_client_share(project_id) and created_by = (select auth.uid())) or private.can_edit_project(project_id))
  with check ((private.has_client_share(project_id) and created_by = (select auth.uid())) or private.can_edit_project(project_id));
-- No delete policy: requests are kept for history.

create or replace function private.change_request_status_allowed(from_status text, to_status text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select from_status = to_status or case from_status
    when 'submitted' then to_status in ('under_review', 'in_progress', 'waiting_for_client', 'resolved', 'rejected', 'cancelled')
    when 'under_review' then to_status in ('in_progress', 'waiting_for_client', 'resolved', 'rejected', 'cancelled')
    when 'in_progress' then to_status in ('under_review', 'waiting_for_client', 'resolved', 'rejected', 'cancelled')
    when 'waiting_for_client' then to_status in ('under_review', 'in_progress', 'resolved', 'rejected', 'cancelled')
    else false end;
$$;

-- Insert: links the request to the review the client is looking at (or the latest one), never to client-chosen
-- versions of another project, and checks the uploaded image belongs to this project.
-- Update: editors change status/response/resolution; the requesting client may cancel or reply while waiting.
create or replace function private.change_request_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  editor boolean := private.can_edit_project(new.project_id);
begin
  if tg_op = 'INSERT' then
    if new.design_review_id is not null and not exists (
      select 1 from public.design_reviews r where r.id = new.design_review_id and r.project_id = new.project_id
    ) then
      raise exception 'The design version belongs to another project' using errcode = 'check_violation';
    end if;
    if new.design_review_id is null then
      select r.id into new.design_review_id from public.design_reviews r
      where r.project_id = new.project_id order by r.review_number desc limit 1;
    end if;
    select r.project_version_id into new.project_version_id from public.design_reviews r where r.id = new.design_review_id;
    if new.reference_image_path is not null and (
      split_part(new.reference_image_path, '/', 1) <> new.project_id::text
      or not exists (select 1 from storage.objects o where o.bucket_id = 'change-request-images' and o.name = new.reference_image_path)
    ) then
      raise exception 'The reference image is not valid' using errcode = 'check_violation';
    end if;
    new.status := 'submitted';
    new.response := null;
    new.responded_by := null;
    new.responded_at := null;
    new.client_reply := null;
    new.resolved_in_review_id := null;
    new.created_at := now();
    return new;
  end if;

  if (new.project_id, new.design_review_id, new.project_version_id, new.category, new.title, new.description,
      new.reference_image_path, new.created_by, new.created_at)
     is distinct from (old.project_id, old.design_review_id, old.project_version_id, old.category, old.title, old.description,
      old.reference_image_path, old.created_by, old.created_at) then
    raise exception 'The request itself cannot be changed; submit a new request instead' using errcode = 'check_violation';
  end if;
  if not private.change_request_status_allowed(old.status, new.status) then
    raise exception 'A change request cannot move from % to %', old.status, new.status using errcode = 'check_violation';
  end if;

  if editor then
    if new.client_reply is distinct from old.client_reply then
      raise exception 'Only the client can reply here' using errcode = 'insufficient_privilege';
    end if;
    if new.response is distinct from old.response then
      new.responded_by := (select auth.uid());
      new.responded_at := now();
    else
      new.responded_by := old.responded_by;
      new.responded_at := old.responded_at;
    end if;
    if new.resolved_in_review_id is distinct from old.resolved_in_review_id and new.resolved_in_review_id is not null
       and not exists (select 1 from public.design_reviews r where r.id = new.resolved_in_review_id and r.project_id = new.project_id) then
      raise exception 'The design version belongs to another project' using errcode = 'check_violation';
    end if;
  else
    -- The requesting client (RLS checked ownership and the share).
    if (new.response, new.responded_by, new.responded_at, new.resolved_in_review_id)
       is distinct from (old.response, old.responded_by, old.responded_at, old.resolved_in_review_id) then
      raise exception 'Only the workshop can respond to change requests' using errcode = 'insufficient_privilege';
    end if;
    if new.status <> old.status and not (
      new.status = 'cancelled'
      or (old.status = 'waiting_for_client' and new.status = 'under_review' and new.client_reply is distinct from old.client_reply)
    ) then
      raise exception 'You can cancel the request or reply when the workshop is waiting for you' using errcode = 'insufficient_privilege';
    end if;
    if new.client_reply is distinct from old.client_reply and old.status <> 'waiting_for_client' then
      raise exception 'You can reply when the workshop is waiting for you' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.change_request_status_allowed(text, text) from public, anon;
grant execute on function private.change_request_status_allowed(text, text) to authenticated;
revoke all on function private.change_request_before_write() from public, anon, authenticated;

create or replace function private.change_request_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  project_name text;
begin
  select p.name into project_name from public.projects p where p.id = new.project_id;
  if tg_op = 'INSERT' then
    perform private.notify_project_staff(new.project_id, 'change_request_submitted',
      format('New change request for %s', project_name), new.title);
  elsif new.response is distinct from old.response or new.status is distinct from old.status then
    if private.can_edit_project(new.project_id) then
      perform private.notify_user(new.created_by, new.project_id, 'change_request_updated',
        format('Update on your change request: %s', new.title), replace(new.status, '_', ' '),
        '/portal/projects/' || new.project_id);
    else
      perform private.notify_project_staff(new.project_id, 'change_request_updated',
        format('Client updated a change request for %s', project_name), format('%s: %s', new.title, replace(new.status, '_', ' ')));
    end if;
  end if;
  return null;
end;
$$;
revoke all on function private.change_request_notify() from public, anon, authenticated;

create or replace trigger change_request_before_write before insert or update on public.change_requests
  for each row execute function private.change_request_before_write();
create or replace trigger set_updated_at before update on public.change_requests
  for each row execute function private.set_updated_at();
create or replace trigger change_request_notify after insert or update on public.change_requests
  for each row execute function private.change_request_notify();
create or replace trigger audit_row after insert or update or delete on public.change_requests
  for each row execute function private.audit_row();
create or replace trigger prevent_parent_change before update of project_id on public.change_requests
  for each row execute function private.prevent_parent_change('project_id');

-- Reference images: private bucket, path `<project_id>/<uuid>.<ext>`, 5 MB, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('change-request-images', 'change-request-images', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "change-request-images: project viewers select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'change-request-images'
    and (private.can_view_project_internal(private.uuid_or_null(split_part(name, '/', 1)))
         or private.has_client_share(private.uuid_or_null(split_part(name, '/', 1))))
  );
create policy "change-request-images: clients or editors insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'change-request-images'
    and (private.has_client_share(private.uuid_or_null(split_part(name, '/', 1)))
         or private.can_edit_project(private.uuid_or_null(split_part(name, '/', 1))))
  );
-- No update/delete policies: uploaded references stay with the request.

-- ============================================================================================ client quotation responses

create table if not exists public.quotation_client_responses (
  id           uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations (id) on delete cascade,
  project_id   uuid not null references public.projects (id) on delete cascade,
  client_id    uuid references public.profiles (id) on delete set null,
  response     text not null check (response in ('accepted', 'rejected', 'comment')),
  comment      text check (char_length(comment) <= 2000),
  created_at   timestamptz not null default now()
);
create index if not exists quotation_client_responses_quotation_idx on public.quotation_client_responses (quotation_id, created_at);
create index if not exists quotation_client_responses_project_idx on public.quotation_client_responses (project_id);
create index if not exists quotation_client_responses_client_idx on public.quotation_client_responses (client_id);

alter table public.quotation_client_responses enable row level security;
revoke all on public.quotation_client_responses from anon;

create policy "quotation_client_responses: admins or shared clients select" on public.quotation_client_responses
  for select to authenticated
  using ((select private.is_admin()) or (private.has_client_share(project_id) and private.can_view_quotation(quotation_id)));
-- Inserts through respond_to_quotation only.

create or replace trigger audit_row after insert or update or delete on public.quotation_client_responses
  for each row execute function private.audit_row();

-- A client accepts, rejects or comments on a quotation shared with them. Accepting never starts production:
-- production orders still need an approved project, a current manufacturing snapshot and staff action.
create or replace function public.respond_to_quotation(p_quotation_id uuid, p_response text, p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  q record;
  response_id uuid;
begin
  if p_response not in ('accepted', 'rejected', 'comment') then
    raise exception 'Unknown response' using errcode = '22023';
  end if;
  if p_comment is not null and char_length(p_comment) > 2000 then
    raise exception 'The comment is too long' using errcode = '22001';
  end if;
  if p_response = 'comment' and coalesce(btrim(p_comment), '') = '' then
    raise exception 'Please write a comment' using errcode = '22023';
  end if;

  select qq.id, qq.project_id, qq.status, qq.superseded_at, qq.valid_until, qq.quotation_number, qq.version_number
    into q from public.quotations qq where qq.id = p_quotation_id for update;
  if not found or not private.has_role('client') or not private.can_view_quotation(p_quotation_id) then
    raise exception 'Unknown quotation' using errcode = 'P0002';
  end if;

  if p_response <> 'comment' then
    if q.superseded_at is not null then
      raise exception 'A newer version of this quotation exists' using errcode = '55000';
    end if;
    if q.status not in ('sent', 'viewed') then
      raise exception 'This quotation is no longer open for a decision' using errcode = '55000';
    end if;
    if p_response = 'accepted' and (q.valid_until is null or q.valid_until < current_date) then
      raise exception 'This quotation has expired; ask the workshop for a new version' using errcode = '55000';
    end if;
    update public.quotations set status = p_response where id = q.id;
  end if;

  insert into public.quotation_client_responses (quotation_id, project_id, client_id, response, comment)
  values (q.id, q.project_id, (select auth.uid()), p_response, nullif(btrim(p_comment), ''))
  returning id into response_id;

  perform private.notify_project_staff(q.project_id, 'quotation_' || p_response,
    format('Client %s quotation %s v%s', case p_response when 'comment' then 'commented on' else p_response end,
      q.quotation_number, q.version_number),
    coalesce(left(p_comment, 300), 'No comment.'), true);
  return response_id;
end;
$$;
revoke all on function public.respond_to_quotation(uuid, text, text) from public, anon;
grant execute on function public.respond_to_quotation(uuid, text, text) to authenticated;

-- First view by a client moves a sent quotation to "viewed".
create or replace function public.mark_quotation_viewed(p_quotation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.has_role('client') and private.can_view_quotation(p_quotation_id) then
    update public.quotations set status = 'viewed'
    where id = p_quotation_id and status = 'sent' and superseded_at is null;
  end if;
end;
$$;
revoke all on function public.mark_quotation_viewed(uuid) from public, anon;
grant execute on function public.mark_quotation_viewed(uuid) to authenticated;

-- Customer-facing header for the quotation PDF (company and billing details), for anyone who may see the quotation.
create or replace function public.quotation_document_header(p_quotation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'company', (select jsonb_build_object('name', s.company_name, 'address', s.company_address, 'email', s.company_email,
                  'phone', s.company_phone, 'tax_id', s.company_tax_id) from public.workshop_settings s limit 1),
    'customer', jsonb_build_object('name', c.name, 'company_name', c.company_name, 'email', c.email, 'phone', c.phone,
                  'address_line1', c.address_line1, 'address_line2', c.address_line2, 'city', c.city,
                  'postal_code', c.postal_code, 'country_code', c.country_code),
    'project', jsonb_build_object('name', p.name, 'code', p.code, 'site_address', p.site_address))
  from public.quotations q
  join public.customers c on c.id = q.customer_id
  join public.projects p on p.id = q.project_id
  where q.id = p_quotation_id and private.can_view_quotation(p_quotation_id);
$$;
revoke all on function public.quotation_document_header(uuid) from public, anon;
grant execute on function public.quotation_document_header(uuid) to authenticated;

-- ============================================================================================ notification triggers

create or replace function private.client_share_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_user(new.client_id, new.project_id, 'project_shared',
    format('Project shared with you: %s', (select p.name from public.projects p where p.id = new.project_id)),
    'You can now follow this project in your client portal.', '/portal/projects/' || new.project_id);
  return null;
end;
$$;
revoke all on function private.client_share_notify() from public, anon, authenticated;
create or replace trigger client_share_notify after insert on public.client_shares
  for each row execute function private.client_share_notify();

create or replace function private.quotation_share_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.shared_with_client and not old.shared_with_client and new.archived_at is null then
    perform private.notify_project_clients(new.project_id, 'quotation_shared',
      format('Quotation %s (version %s) is available', new.quotation_number, new.version_number),
      'Review the quotation in your client portal.');
  end if;
  return null;
end;
$$;
revoke all on function private.quotation_share_notify() from public, anon, authenticated;
create or replace trigger quotation_share_notify after update of shared_with_client on public.quotations
  for each row execute function private.quotation_share_notify();

create or replace function private.production_event_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := private.production_order_project_id(new.production_order_id);
  title text;
begin
  title := case
    when new.event_type = 'status_changed' and new.from_value = 'design_approved' and new.to_value = 'materials_preparation' then 'Production started'
    when new.event_type = 'status_changed' and new.to_value = 'ready_for_installation' and new.from_value = 'quality_control' then 'Your furniture is ready for installation'
    when new.event_type = 'status_changed' and new.to_value = 'completed' then 'Production completed'
    when new.event_type = 'installation_scheduled' then 'Installation scheduled'
    when new.event_type = 'installation_rescheduled' then 'Installation rescheduled'
    when new.event_type = 'installation_status_changed' and new.to_value = 'completed' then 'Installation completed'
  end;
  if title is not null and target is not null then
    perform private.notify_project_clients(target, 'production_update', title, 'See the project timeline for details.');
  end if;
  return null;
end;
$$;
revoke all on function private.production_event_notify() from public, anon, authenticated;
create or replace trigger production_event_notify after insert on public.production_events
  for each row execute function private.production_event_notify();

create or replace function private.project_completed_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform private.notify_project_clients(new.id, 'project_completed', format('%s is completed', new.name),
      'Thank you for working with us.');
  end if;
  return null;
end;
$$;
revoke all on function private.project_completed_notify() from public, anon, authenticated;
create or replace trigger project_completed_notify after update of status on public.projects
  for each row execute function private.project_completed_notify();

-- ============================================================================================ timeline

-- Project events from recorded data only (nothing is invented). Clients get customer-facing events only.
create or replace function public.project_timeline(p_project_id uuid)
returns table (occurred_at timestamptz, event_type text, title text, detail text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  internal boolean := private.can_view_project_internal(p_project_id);
  uid uuid := (select auth.uid());
begin
  if not internal and not private.has_client_share(p_project_id) then
    return;
  end if;

  return query
  select * from (
    select p.created_at, 'project_created'::text, 'Project created'::text, null::text
    from public.projects p where p.id = p_project_id
    union all
    select cs.created_at, 'project_shared', 'Project shared with the client', null
    from public.client_shares cs where cs.project_id = p_project_id and (internal or cs.client_id = uid)
    union all
    select r.published_at, 'design_shared', format('Design version %s shared for review', r.review_number), r.message
    from public.design_reviews r where r.project_id = p_project_id
    union all
    select a.created_at, 'design_' || a.decision,
      format('Design version %s: %s', r.review_number, case a.decision when 'approved' then 'approved'
        when 'changes_requested' then 'changes requested' else 'rejected' end),
      a.comment
    from public.design_approvals a join public.design_reviews r on r.id = a.design_review_id where a.project_id = p_project_id
    union all
    select e.created_at, 'quotation_shared', format('Quotation %s (version %s) shared', q.quotation_number, q.version_number), null
    from public.quotation_events e join public.quotations q on q.id = e.quotation_id
    where q.project_id = p_project_id and e.event_type = 'shared'
      and (private.is_admin() or private.can_view_quotation(q.id))
    union all
    select qr.created_at, 'quotation_' || qr.response,
      format('Quotation %s (version %s) %s', q.quotation_number, q.version_number,
        case qr.response when 'comment' then 'commented' else qr.response end), qr.comment
    from public.quotation_client_responses qr join public.quotations q on q.id = qr.quotation_id
    where qr.project_id = p_project_id and (private.is_admin() or private.can_view_quotation(q.id))
    union all
    select cr.created_at, 'change_request_submitted', format('Change request submitted: %s', cr.title), null
    from public.change_requests cr where cr.project_id = p_project_id
    union all
    select cr.responded_at, 'change_request_updated', format('Change request answered: %s', cr.title), replace(cr.status, '_', ' ')
    from public.change_requests cr where cr.project_id = p_project_id and cr.responded_at is not null
    union all
    select pe.created_at,
      case when pe.to_value = 'materials_preparation' then 'production_started'
           when pe.to_value = 'ready_for_installation' then 'ready_for_installation'
           when pe.to_value = 'completed' then 'production_completed' end,
      case when pe.to_value = 'materials_preparation' then 'Production started'
           when pe.to_value = 'ready_for_installation' then 'Ready for installation'
           when pe.to_value = 'completed' then 'Production completed' end,
      null
    from public.production_events pe join public.production_orders po on po.id = pe.production_order_id
    where po.project_id = p_project_id and pe.event_type = 'status_changed'
      and ((pe.from_value = 'design_approved' and pe.to_value = 'materials_preparation')
        or (pe.from_value = 'quality_control' and pe.to_value = 'ready_for_installation')
        or pe.to_value = 'completed')
    union all
    select pe.created_at, 'installation_' || case pe.event_type when 'installation_status_changed' then 'completed' else 'scheduled' end,
      case pe.event_type when 'installation_scheduled' then 'Installation scheduled'
        when 'installation_rescheduled' then 'Installation rescheduled' else 'Installation completed' end,
      case when pe.event_type <> 'installation_status_changed' then
        (select to_char(i.planned_start at time zone 'UTC', 'YYYY-MM-DD') from public.installations i where i.production_order_id = po.id) end
    from public.production_events pe join public.production_orders po on po.id = pe.production_order_id
    where po.project_id = p_project_id
      and (pe.event_type in ('installation_scheduled', 'installation_rescheduled')
        or (pe.event_type = 'installation_status_changed' and pe.to_value = 'completed'))
    union all
    select v.created_at, 'project_completed', 'Project completed', null
    from public.project_versions v
    where v.project_id = p_project_id and v.snapshot ->> 'status' = 'completed' and v.label like 'Status:%'
  ) t (occurred_at, event_type, title, detail)
  order by t.occurred_at desc;
end;
$$;
revoke all on function public.project_timeline(uuid) from public, anon;
grant execute on function public.project_timeline(uuid) to authenticated;

-- ============================================================================================ tightened design access

-- Clients see the design only through published reviews.
drop policy if exists "rooms: select" on public.rooms;
create policy "rooms: select" on public.rooms
  for select to authenticated
  using (private.can_view_project_internal(project_id) and (deleted_at is null or (select private.is_admin())));

drop policy if exists "walls: select" on public.walls;
create policy "walls: select" on public.walls
  for select to authenticated
  using (private.can_view_project_internal(private.room_project_id(room_id)));

drop policy if exists "room_openings: select" on public.room_openings;
create policy "room_openings: select" on public.room_openings
  for select to authenticated
  using (private.can_view_project_internal(private.wall_project_id(wall_id)));

drop policy if exists "room_obstacles: select" on public.room_obstacles;
create policy "room_obstacles: select" on public.room_obstacles
  for select to authenticated
  using (private.can_view_project_internal(private.room_project_id(room_id)));

drop policy if exists "furniture_items: select" on public.furniture_items;
create policy "furniture_items: select" on public.furniture_items
  for select to authenticated
  using (private.can_view_project_internal(project_id));

drop policy if exists "countertops: select" on public.countertops;
create policy "countertops: select" on public.countertops
  for select to authenticated
  using (private.can_view_project_internal(project_id));

-- Clients see only the project versions that were published to them.
drop policy if exists "project_versions: select" on public.project_versions;
create policy "project_versions: select" on public.project_versions
  for select to authenticated
  using (
    private.can_view_project_internal(project_id)
    or (private.has_client_share(project_id)
        and exists (select 1 from public.design_reviews r where r.project_version_id = project_versions.id))
  );
