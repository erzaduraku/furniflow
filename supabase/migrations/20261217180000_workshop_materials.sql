-- Workshop materials from the client's SketchUp files. Additive only.
--
-- Ids are the same as the preview catalog (`features/furniture/preview-materials.ts`), so cabinets that already use
-- `punetoria:*` get real manufacturing data from these rows. Existing rows are never overwritten.
--
-- PLACEHOLDERS (to be confirmed with the workshop; nothing here is a supplier value):
--   * sheet_length_mm / sheet_width_mm are null: TODO sheet size per board and per Evora slab.
--   * waste_pct is null: the workshop default applies until set.
--   * prices are not inserted: see the commented template at the end (catalog_prices, admin-only).
--   * has_grain is false for all rows: TODO confirm whether veined Evora slabs must keep their direction.

insert into public.materials
  (id, name, category, thickness_mm, sheet_length_mm, sheet_width_mm, has_grain, color, roughness, texture_url)
values
  -- Boards (sheet size: TODO)
  ('punetoria:iverica-bardhe', 'Iverica e bardhë 18 mm', 'melamine', 18, null, null, false, '#f2f1ec', 0.6, null),
  ('punetoria:iverica-gri', 'Iverica gri 18 mm', 'melamine', 18, null, null, false, '#90968e', 0.6, null),
  ('punetoria:mediapan', 'Mediapan (MDF) 18 mm', 'mdf', 18, null, null, false, '#cccbc1', 0.75, null),
  ('punetoria:lesonit', 'Lesonit 3 mm', 'hdf', 3, null, null, false, '#a78563', 0.85, null),
  ('punetoria:gola', 'Profil gola (alumin i zi)', 'other', null, null, null, false, '#1e1e1e', 0.4, null),
  -- Evora ceramic worktops, 12 mm, with texture images in public/materials/evora (slab size: TODO)
  ('punetoria:evora-belgian-fossil', 'Evora Belgian Fossil', 'worktop', 12, null, null, false, '#29282a', 0.4, '/materials/evora/belgian-fossil.jpg'),
  ('punetoria:evora-belgique', 'Evora Belgique', 'worktop', 12, null, null, false, '#332c26', 0.4, '/materials/evora/belgique.jpg'),
  ('punetoria:evora-beton', 'Evora Beton', 'worktop', 12, null, null, false, '#b4b1aa', 0.4, '/materials/evora/beton.jpg'),
  ('punetoria:evora-black', 'Evora Black', 'worktop', 12, null, null, false, '#222629', 0.4, '/materials/evora/black.jpg'),
  ('punetoria:evora-desert-anthracite', 'Evora Desert Anthracite', 'worktop', 12, null, null, false, '#54504d', 0.4, '/materials/evora/desert-anthracite.jpg'),
  ('punetoria:evora-desert-brown', 'Evora Desert Brown', 'worktop', 12, null, null, false, '#6a6359', 0.4, '/materials/evora/desert-brown.jpg'),
  ('punetoria:evora-desert-grey', 'Evora Desert Grey', 'worktop', 12, null, null, false, '#949590', 0.4, '/materials/evora/desert-grey.jpg'),
  ('punetoria:evora-elegance', 'Evora Elegance', 'worktop', 12, null, null, false, '#e5e4de', 0.4, '/materials/evora/elegance.jpg'),
  ('punetoria:evora-flash-black', 'Evora Flash Black', 'worktop', 12, null, null, false, '#3c3d38', 0.4, '/materials/evora/flash-black.jpg'),
  ('punetoria:evora-glossy-black', 'Evora Glossy Black', 'worktop', 12, null, null, false, '#222629', 0.4, '/materials/evora/glossy-black.jpg'),
  ('punetoria:evora-iron-copper', 'Evora Iron Copper', 'worktop', 12, null, null, false, '#4e392e', 0.4, '/materials/evora/iron-copper.jpg'),
  ('punetoria:evora-iron-grey', 'Evora Iron Grey', 'worktop', 12, null, null, false, '#4a4b47', 0.4, '/materials/evora/iron-grey.jpg'),
  ('punetoria:evora-krypton', 'Evora Krypton', 'worktop', 12, null, null, false, '#b3b1a9', 0.4, '/materials/evora/krypton.jpg'),
  ('punetoria:evora-lime-black', 'Evora Lime Black', 'worktop', 12, null, null, false, '#545552', 0.4, '/materials/evora/lime-black.jpg'),
  ('punetoria:evora-markina-black', 'Evora Markina Black', 'worktop', 12, null, null, false, '#232323', 0.4, '/materials/evora/markina-black.jpg'),
  ('punetoria:evora-marvel', 'Evora Marvel', 'worktop', 12, null, null, false, '#eaeae4', 0.4, '/materials/evora/marvel.jpg'),
  ('punetoria:evora-miracle', 'Evora Miracle', 'worktop', 12, null, null, false, '#e2dfd6', 0.4, '/materials/evora/miracle.jpg'),
  ('punetoria:evora-neige', 'Evora Neige', 'worktop', 12, null, null, false, '#f5f2eb', 0.4, '/materials/evora/neige.jpg'),
  ('punetoria:evora-ombre', 'Evora Ombre', 'worktop', 12, null, null, false, '#969792', 0.4, '/materials/evora/ombre.jpg'),
  ('punetoria:evora-palazzo', 'Evora Palazzo', 'worktop', 12, null, null, false, '#f6f6f6', 0.4, '/materials/evora/palazzo.jpg'),
  ('punetoria:evora-phedra', 'Evora Phedra', 'worktop', 12, null, null, false, '#aba59b', 0.4, '/materials/evora/phedra.jpg'),
  ('punetoria:evora-prodigy', 'Evora Prodigy', 'worktop', 12, null, null, false, '#9c9990', 0.4, '/materials/evora/prodigy.jpg'),
  ('punetoria:evora-rio-brown', 'Evora Rio Brown', 'worktop', 12, null, null, false, '#71624f', 0.4, '/materials/evora/rio-brown.jpg'),
  ('punetoria:evora-river-beton', 'Evora River Beton', 'worktop', 12, null, null, false, '#b4b1a9', 0.4, '/materials/evora/river-beton.jpg'),
  ('punetoria:evora-rocher-argent', 'Evora Rocher Argent', 'worktop', 12, null, null, false, '#6a6a68', 0.4, '/materials/evora/rocher-argent.jpg'),
  ('punetoria:evora-rocher-noir', 'Evora Rocher Noir', 'worktop', 12, null, null, false, '#343835', 0.4, '/materials/evora/rocher-noir.jpg'),
  ('punetoria:evora-sol', 'Evora Sol', 'worktop', 12, null, null, false, '#7a736a', 0.4, '/materials/evora/sol.jpg'),
  ('punetoria:evora-stucco-dark', 'Evora Stucco Dark', 'worktop', 12, null, null, false, '#72726a', 0.4, '/materials/evora/stucco-dark.jpg'),
  ('punetoria:evora-stucco-light', 'Evora Stucco Light', 'worktop', 12, null, null, false, '#c0bdb6', 0.4, '/materials/evora/stucco-light.jpg'),
  ('punetoria:evora-virtual-black', 'Evora Virtual Black', 'worktop', 12, null, null, false, '#272622', 0.4, '/materials/evora/virtual-black.jpg'),
  ('punetoria:evora-wonder', 'Evora Wonder', 'worktop', 12, null, null, false, '#d1c8be', 0.4, '/materials/evora/wonder.jpg')
on conflict (id) do nothing;

-- Price template (NOT applied). Fill in with the workshop, then insert through the admin pricing screen or a new
-- migration. unit is 'sheet', 'm2' or 'm'; currency is ISO 4217.
--
-- insert into public.catalog_prices (material_id, unit, unit_cost, currency, supplier) values
--   ('punetoria:iverica-bardhe', 'sheet', /* TODO price */ 0, 'EUR', /* TODO supplier */ null),
--   ('punetoria:iverica-gri',    'sheet', /* TODO price */ 0, 'EUR', null),
--   ('punetoria:mediapan',       'sheet', /* TODO price */ 0, 'EUR', null),
--   ('punetoria:lesonit',        'sheet', /* TODO price */ 0, 'EUR', null),
--   ('punetoria:gola',           'm',     /* TODO price */ 0, 'EUR', null),
--   ('punetoria:evora-<name>',   'm2',    /* TODO price */ 0, 'EUR', null);
