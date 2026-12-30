-- Starting materials: sheet sizes, the six finishes of the kitchen steps and one edge band, for new and existing firms.
alter table private.starter_materials add column sheet_length_mm integer, add column sheet_width_mm integer;

update private.starter_materials set sheet_length_mm = 2800, sheet_width_mm = 2070
where id in ('punetoria:iverica-bardhe', 'punetoria:iverica-gri', 'punetoria:mediapan');
update private.starter_materials set sheet_length_mm = 2440, sheet_width_mm = 1220 where id = 'punetoria:lesonit';

insert into private.starter_materials (id, name, category, thickness_mm, sheet_length_mm, sheet_width_mm, has_grain, color, roughness) values
  ('preview:white',         'Melaminë e bardhë 18 mm',   'melamine',     18, 2800, 2070, false, '#f2f0ea', 0.6),
  ('preview:light-grey',    'Melaminë gri 18 mm',        'melamine',     18, 2800, 2070, false, '#8c8f8e', 0.6),
  ('preview:anthracite',    'Melaminë antracit 18 mm',   'melamine',     18, 2800, 2070, false, '#3a3c40', 0.55),
  ('preview:oak',           'Dekor lisi natyral 18 mm',  'melamine',     18, 2800, 2070, true,  '#c49a6c', 0.7),
  ('preview:walnut',        'Dekor arre 18 mm',          'melamine',     18, 2800, 2070, true,  '#5a3a24', 0.7),
  ('preview:sage',          'Mediapan i lyer gjelbër 18 mm', 'mdf',      18, 2800, 2070, false, '#6b7558', 0.35),
  ('punetoria:kant-abs-1',  'Kant ABS 1 mm',             'edge_banding',  1, null, null, false, null, null);

create or replace function private.create_organization_materials()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.materials (organization_id, id, name, category, thickness_mm, sheet_length_mm, sheet_width_mm, has_grain, color, roughness, texture_url)
  select new.id, s.id, s.name, s.category, s.thickness_mm, s.sheet_length_mm, s.sheet_width_mm, s.has_grain, s.color, s.roughness, s.texture_url
  from private.starter_materials s;
  return null;
end;
$$;

-- Firms that exist already: add the missing rows, then the missing sheet sizes.
insert into public.materials (organization_id, id, name, category, thickness_mm, sheet_length_mm, sheet_width_mm, has_grain, color, roughness, texture_url)
select o.id, s.id, s.name, s.category, s.thickness_mm, s.sheet_length_mm, s.sheet_width_mm, s.has_grain, s.color, s.roughness, s.texture_url
from public.organizations o cross join private.starter_materials s
where s.id like 'preview:%' or s.id = 'punetoria:kant-abs-1'
on conflict (organization_id, id) do nothing;

update public.materials m
set sheet_length_mm = s.sheet_length_mm, sheet_width_mm = s.sheet_width_mm
from private.starter_materials s
where s.id = m.id and m.sheet_length_mm is null and s.sheet_length_mm is not null and m.thickness_mm = s.thickness_mm;
