-- The client approves once (prompt 11, Part 4): approving a design version also accepts the offer attached to it, or does
-- neither. Also what a client may read about the order of their project, and which projects still wait for a price.

-- ============================================================================================ what is recorded

alter table public.design_approvals
  add column if not exists signer_name text check (char_length(signer_name) <= 200),
  -- SVG path of the client's signature in a 300 × 96 box: move and line commands with whole numbers only.
  add column if not exists signature text check (char_length(signature) <= 20000 and signature ~ '^[ML0-9 ]+$');

-- ============================================================================================ one decision

-- One more argument, so the old function goes: two with defaults would make calls ambiguous. Calls that do not send a
-- signature keep working.
drop function public.decide_design_review(uuid, text, text, uuid);

create function public.decide_design_review(
  p_review_id uuid,
  p_decision text,
  p_comment text default null,
  p_on_behalf_of uuid default null,
  p_signature text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  rev public.design_reviews%rowtype;
  offer record;
  decider uuid;
  approval_id uuid;
  customer_name text;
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

  -- The offer of this version is accepted together with it. Any refusal here leaves the design undecided as well.
  if p_decision = 'approved' and rev.quotation_id is not null then
    -- A price is accepted: for somebody else, only an administrator may do that.
    if p_on_behalf_of is not null and not private.is_project_admin(rev.project_id) then
      raise exception 'Only an administrator can accept the offer for the client' using errcode = '42501';
    end if;
    select qq.status, qq.superseded_at, qq.archived_at, qq.shared_with_client, qq.valid_until into offer
    from public.quotations qq where qq.id = rev.quotation_id for update;
    if offer.superseded_at is not null then
      raise exception 'A newer version of this quotation exists' using errcode = '55000';
    end if;
    if offer.archived_at is not null or not offer.shared_with_client or offer.status not in ('sent', 'viewed', 'accepted') then
      raise exception 'This quotation is no longer open for a decision' using errcode = '55000';
    end if;
    if offer.status <> 'accepted' then
      if offer.valid_until is null or offer.valid_until < current_date then
        raise exception 'This quotation has expired; ask the workshop for a new version' using errcode = '55000';
      end if;
      update public.quotations set status = 'accepted' where id = rev.quotation_id;
      insert into public.quotation_client_responses (quotation_id, project_id, client_id, response, comment)
      values (rev.quotation_id, rev.project_id, decider, 'accepted', nullif(btrim(p_comment), ''));
    end if;
  end if;

  select left(c.name, 200) into customer_name
  from public.projects p join public.customers c on c.id = p.customer_id
  where p.id = rev.project_id;

  insert into public.design_approvals (design_review_id, project_id, project_version_id, quotation_id, client_id, recorded_by,
    decision, comment, design_hash, signer_name, signature)
  values (rev.id, rev.project_id, rev.project_version_id, rev.quotation_id, decider, uid, p_decision, nullif(btrim(p_comment), ''),
    rev.design_hash, customer_name,
    -- A signature is the client's own: never stored with a decision somebody else recorded.
    case when p_on_behalf_of is null and p_decision = 'approved' then p_signature end)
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
revoke all on function public.decide_design_review(uuid, text, text, uuid, text) from public, anon;
grant execute on function public.decide_design_review(uuid, text, text, uuid, text) to authenticated;

-- ============================================================================================ no acceptance beside it

-- Same as before, plus: an offer that belongs to a design is not accepted while the project's newest design version is
-- waiting for the client or was sent back.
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
    if p_response = 'accepted'
      and exists (select 1 from public.design_reviews r where r.quotation_id = q.id)
      and (select r.status from public.design_reviews r where r.project_id = q.project_id and r.status <> 'superseded'
           order by r.review_number desc limit 1) is distinct from 'approved' then
      raise exception 'Approve the design to accept this offer' using errcode = '55000';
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

-- ============================================================================================ the client's order

-- Stage and dates of the project's order, for "Porosia". production_orders stays staff-only: no numbers, people,
-- notes or prices come back.
create function public.portal_order(p_project_id uuid)
returns table (stage text, materials_at timestamptz, production_at timestamptz, control_at timestamptz,
               ready_at timestamptz, install_start timestamptz, install_end timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with reached as (
    select e.production_order_id, e.to_value, min(e.created_at) as at
    from public.production_events e
    join public.production_orders o on o.id = e.production_order_id
    where o.project_id = p_project_id and e.event_type = 'status_changed'
    group by e.production_order_id, e.to_value
  )
  select po.status,
    (select r.at from reached r where r.production_order_id = po.id and r.to_value = 'materials_preparation'),
    (select r.at from reached r where r.production_order_id = po.id and r.to_value = 'cutting'),
    (select r.at from reached r where r.production_order_id = po.id and r.to_value = 'quality_control'),
    (select r.at from reached r where r.production_order_id = po.id and r.to_value = 'ready_for_installation'),
    i.planned_start, i.planned_end
  from public.production_orders po
  join public.projects p on p.id = po.project_id and p.deleted_at is null
  left join public.installations i on i.production_order_id = po.id and i.status <> 'cancelled'
  where po.project_id = p_project_id and po.status <> 'cancelled'
    and (private.has_client_share(p_project_id) or private.can_view_project_internal(p_project_id))
  order by po.created_at desc
  limit 1;
$$;
revoke all on function public.portal_order(uuid) from public, anon;
grant execute on function public.portal_order(uuid) to authenticated;

-- ============================================================================================ waiting for a price

-- Of the given projects, those whose newest design version was approved without an offer and that have no accepted
-- offer. Employees cannot read quotations, so they learn only this much, and only for projects they can already see.
create function public.projects_awaiting_price(p_project_ids uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.projects p
  cross join lateral (
    select r.status, r.quotation_id from public.design_reviews r
    where r.project_id = p.id and r.status <> 'superseded'
    order by r.review_number desc
    limit 1
  ) newest
  where p.id = any(p_project_ids) and p.deleted_at is null and private.can_view_project_internal(p.id)
    and newest.status = 'approved' and newest.quotation_id is null
    and not exists (
      select 1 from public.quotations q where q.project_id = p.id and q.status = 'accepted' and q.superseded_at is null
    );
$$;
revoke all on function public.projects_awaiting_price(uuid[]) from public, anon;
grant execute on function public.projects_awaiting_price(uuid[]) to authenticated;
