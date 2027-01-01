-- "Standardi i punëtorisë" (Cilësimet › Materialet): the legs and the edging every new cabinet of a firm starts with.
-- Saved cabinets keep their own values; nothing here changes them.
alter table public.workshop_settings
  add column if not exists default_leg_height_mm integer not null default 100
    check (default_leg_height_mm between 60 and 180),
  -- Null = the edging cabinets have without a choice (1 mm ABS).
  add column if not exists default_edge_banding_id text;

-- Only a material of the same firm; when it is deleted the firm is back at the 1 mm ABS.
alter table public.workshop_settings
  add constraint workshop_settings_default_edge_banding_fkey
  foreign key (organization_id, default_edge_banding_id)
  references public.materials (organization_id, id)
  on delete set null (default_edge_banding_id);

-- workshop_settings is admin-only; employees who design a kitchen read these two values through the function that already
-- gives them the hardware rules. Same access check as before; the grants of the function stay.
create or replace function public.workshop_hardware_rules()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(s.hardware_rules, '{}'::jsonb) || jsonb_build_object('newCabinets', jsonb_build_object(
    'legHeightMm', s.default_leg_height_mm,
    'edgeBanding', (
      select jsonb_build_object('materialId', m.id, 'thicknessMm', m.thickness_mm)
      from public.materials m
      where m.organization_id = s.organization_id and m.id = s.default_edge_banding_id
        and m.is_active and m.category = 'edge_banding' and m.thickness_mm > 0
    )
  ))
  from public.workshop_settings s
  where private.is_staff() and s.organization_id = private.current_org_id();
$$;
