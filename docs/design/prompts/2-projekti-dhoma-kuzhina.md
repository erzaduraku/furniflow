# Prompt 2 · New project, project hub, room and kitchen flow

Read `docs/design/prompts/00-rules.md` first.
Design files: ProjektIRi, Projekti, Main, Dyer, Kuzhina, Gatshme, Pershtate, Rregullo, Perfundo.
The flow is a wizard: 1 Dhoma → 2 Dyer & dritare → 3 Kuzhina (3a/3b) → 4 Rregullo → 5 Përfundo,
with a step bar on top as in the design. Every step saves automatically; the user can go back.

## Screens
1. **ProjektIRi (B)** – 3 numbered steps on one page: "Për kë?" (search existing client or
   "klient i ri" inline form), "Çfarë po bëni?" tiles (Kuzhinë, Dollap, Dhomë gjumi,
   Dhomë ndenjeje, Banjo, Tjetër), "Ku montohet?" (address/city). Creates the project and opens
   step 1 for Kuzhinë (other types open the project hub).
2. **Projekti (C)** – project hub: header with stage, big next action (e.g. "Krijo porosinë e
   prodhimit" when approved), client card, "Çfarë ka ndodhur" timeline (measurement, versions,
   quotation sent, client approval, change requests, payments), "Dokumentet" (quotation PDF,
   production order, photos). Links to every later screen.
3. **Main (1 · Dhoma)** – room shape tiles Drejtkëndësh / Forma L / Forma U, wall lengths in mm
   (walls A, B, C, D …), height, live top plan (Konva) with dimensions. If a phone measurement
   exists (prompt 6), prefill it and show "Nga matja në vend".
4. **Dyer (2)** – on the plan: "+ Derë", "+ Dritare", "+ Ujë / shkarkim", "+ Tjetër"
   (radiator, column, socket); each item: wall, distance from corner, width, height, sill height.
   Drag on the plan, numeric edit in the side panel.
5. **Kuzhina (3)** – layout tiles Rresht / L / U / Ishull, which walls are used, "Mbush
   automatikisht" fills the walls with cabinets. Link "Më shpejt: nis nga një kuzhinë e gatshme"
   → Gatshme.
6. **Gatshme (3a)** – filters Të gjitha / Në rresht / L / U / Me ishull; 4 template cards (e.g.
   "Forma L · Arra dhe e bardhë"), each preview ALREADY FITTED to this room, with price estimate
   and a warning when it does not fit. Click → Pershtate.
7. **Pershtate (3b)** – shows the fitted template, "Çfarë ndryshoi" (list of automatic changes:
   widths changed, filler added, tall unit moved away from window …), "Ndrysho shpejt": fronts
   (Arra, E bardhë, Antracit, Gjelbër), Banaku (Marvel, Lisi, Beton), handles (Pa doreza,
   Shufër e zezë, Inoks), "Ktheje" undo. Price updates live.
8. **Rregullo (4)** – fine tuning: tabs Plani / Muri A / Muri B, select a cabinet, width chips
   30 40 45 50 60 80 90 …, type Dyer / Sirtarë / Raft i hapur / Pajisje, count 2 / 3 / 4,
   Dyfisho, Fshi, Zhbëj, "Trego të gjitha masat", Apliko. Panel "Këshilltari" lists rule
   warnings (e.g. dishwasher next to sink, min 300 mm worktop beside hob, fridge not next to oven,
   door clearance, gap left on wall) with one-click fix.
9. **Perfundo (5)** – "Kuzhina është gati", summary (size, cabinets, materials, price estimate),
   "Çfarë bëjmë tani?": open 3D/editor, make quotation, send presentation to client.

## Logic (pure functions in `lib/`, with unit tests)
- Templates as data (`lib/templates/*.ts`): ordered modules per wall with role (sink, hob, fridge,
  tall, corner, drawer, door), min/max/preferred width, allowed steps (50 mm).
- `fitTemplateToRoom(template, room, openings)` → cabinets + list of changes. Rules: keep sink near
  water point, never block doors/windows (tall units), fillers ≥ 30 mm, prefer standard widths,
  corner solutions for L/U, island needs ≥ 900 mm walkway. Deterministic.
- `adviseKitchen(layout)` → warnings with fix actions (used by Rregullo).
- Template fitting and advice work in the browser; only the result is saved.

## Data
Reuse rooms / room_objects / cabinets tables. If templates need storage beyond code (workshop's own
templates later), propose it but do not build it now. Any migration → show SQL first.

## Done when
A new kitchen can be made from zero in under 3 minutes through 1→5 or through 3a→3b, every screen
matches its design file, tests cover fit + advice, checks + build green, commit, report.
