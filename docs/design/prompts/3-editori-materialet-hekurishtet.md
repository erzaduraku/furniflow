# Prompt 3 · Editor, 3D, materials, hardware and supplier prices

Read `docs/design/prompts/00-rules.md` first.
Design files: Editori, Dizajni3D, Materialet, Hekurishtet, Cmimet.

## Screens
1. **Editori** – simplified furniture editor: catalog tabs "Punëtoria" (workshop components) and
   "Pajisje & dekor" (appliances, decor GLB), search, drag into plan/3D, selected item panel:
   width chips, count 2/3/4, Dyfisho, Fshi, Ndrysho, contextual hint ("ngjitet te muri C").
   Header: live price chip "Totali [ÇMIMI] €" and, after a hardware/material change,
   "+[SHUMA] € nga dorezat e reja"; click → Oferta.
2. **Dizajni3D (6)** – R3F view with camera presets Nga këndi / Përpara / Nga lart, zoom − / +,
   Përshtat, "Ruaj foto" (render in the browser → compress webp → Storage, appears in project
   documents and can be used by the client portal), material side panel, handle chips
   Gola / Shufër / Pullë.
3. **Materialet (6b)** – already built (Ctrl + click multi-select): align texts and panel to the
   design: groups "Të gjitha frontet / Vetëm sirtarët / Vetëm lart / Banaku / Anësoret e dukshme /
   Bazamenti", tabs Fronte / Banaku / Trupi, "Të zgjedhura" list, "Pastro". Keep the priority
   part > cabinet > room > workshop default and the shared `resolveMaterial`.
4. **Hekurishtet (6c)** – tabs Doreza / Shina / Mentesha / Këmbë; scope "Gjithë kuzhina" or
   "Vetëm N të zgjedhurat"; option cards with preview, short description and price per kitchen:
   Doreza: Pa doreza · profil gola, Shufër 128 · 160 · 192 · 320 mm, Profil në buzë, Pullë …;
   Shina: full-extension soft-close / tandembox, length by depth; Mentesha: soft-close 110°/165°;
   Këmbë: adjustable, height by plinth. Summary "Për gjithë kuzhinën · N kuti" with total and delta.
5. **Cmimet (K2)** – supplier price list: "Ngarko listën e re (Excel)" (also CSV), preview table,
   column mapping (kodi, emri, kategoria, njësia, çmimi, furnitori), diff vs current list
   (new / changed price / removed), filters Të gjitha / Doreza / Shina / Mentesha / Këmbë,
   activate list. Parse in the browser (prefer `read-excel-file`; do not add the old `xlsx` package).

## Logic (pure, tested)
- `chooseHardware(cabinet, rules, priceList)`:
  handle length by front width (≤ 400 → 128, ≤ 600 → 160, ≤ 900 → 192, wider → 320; two handles
  on fronts ≥ 1000), handle position by door side/opening; runner length = nearest ≤ inner depth;
  hinges per door by height (≤ 900 → 2, ≤ 1600 → 3, ≤ 2000 → 4, else 5); legs per base cabinet
  by width (≤ 600 → 4, else 6). Rules live in workshop settings with these defaults.
- Hardware lines flow into the cut list/BOM, production order and quotation through the same
  pricing engine (`lineTotal`, decimal money). Price chip in the editor uses the same function.
- Missing price in the active list → line flagged "pa çmim" and quotation cannot be sent
  (same rule as PR #2).

## Data (show SQL first)
- `supplier_price_lists` (workshop, supplier, name, imported_at, active) and
  `supplier_price_items` (list, code, name, category enum doreza|shina|mentesha|kembe|tjeter,
  unit, price numeric(12,2), attrs jsonb for length/size). RLS: workshop staff read, admin write.
- Hardware choice per kitchen/cabinet: reuse cabinet/part metadata if possible, else a small
  `hardware_choices` table. Include hardware in the design snapshot (approval warning on change).
- No scraping of shop websites.

## Done when
Changing handles for the whole kitchen updates 3D, price chip, BOM and quotation in one step,
an Excel list can be imported and activated, screens match the design, tests for chooseHardware
and import mapping, checks + build green, commit, report.
