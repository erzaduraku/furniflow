# Prompt 5 · Workshop board and "Si ta bësh" (parts, cutting, assembly)

Read `docs/design/prompts/00-rules.md` first.
Design files: Punetoria, SiTaBesh, Prerja, Montimi.

> **Decision (2026-12-25): no automatic pricing for now.** The admin types the price of each quotation
> by hand (`workshop_settings.auto_pricing = false`). Pricing code stays behind that switch. Where the
> design files show estimates, price differences or prices per part, leave them out.
All three "Si ta bësh" screens share the left list "Komponentët e porosisë" (K1, K2 …) and a header
"K1 · Kutia poshtë me derë 60"; selecting a component updates the page.

## Screens
1. **Punetoria (E)** – board with columns Materiali / Prerja & kantimi / Shpimi & montimi /
   Kontrolli · gati / Montimi te klienti, counts in headers, order cards (client, due date,
   assignee, progress), filter "Të gjitha / Vetëm të miat", move card to next stage
   (records time + user). Opens the order (Porosia).
2. **SiTaBesh (M · 1 Pjesët dhe masat)** – exploded view of the selected cabinet with numbered
   parts, table "Pjesët e kutisë" (nr, name, L × W × thickness, material, grain, edge banding per
   side, qty), "Hekurishtet" for this cabinet (from prompt 3), "Lista e prerjes", "Kantimi për këtë
   kuti" (metres per edge type), "Printo etiketat e pjesëve" (A4 sheet of labels: order, cabinet,
   part nr, size, edges, small QR with part id).
3. **Prerja (N · 2 Prerja)** – "Plani i pllakave për gjithë porosinë": sheets per material
   (e.g. Pllaka 1 Iverica e bardhë 18, Pllaka 3 MDF Arra 18, Pllaka 4 Lesonit 3) with use %,
   SVG of each sheet with numbered parts (highlight parts of the selected cabinet),
   "Radha e prerjeve" for the chosen sheet (rip cuts then cross cuts, with measurements),
   "Gjithsej për porosinë" (sheets, m² waste, edge metres), "Printo planin".
4. **Montimi (O · 3 Montimi)** – "6 hapa · rreth 25 min", step pager "Hapi 3 nga 6 · Shpina në
   kanal", picture per step, parts and hardware used in the step, tips; checkbox per step.

## Logic (pure, tested, browser only)
- `buildParts(cabinet, materials)` → parts with sizes from cabinet dims, board thickness, back
  in groove, edge rules (visible edges banded). Must match the existing cut-list numbers.
- `nestSheets(parts, { sheet: 2800 × 2070, kerf: 4, trim: 10, grainLocked })` → guillotine
  strip packing, deterministic, rotation allowed only when grain is not locked. Run it in a Web
  Worker for big orders. Expected on the sample order: about 2 sheets at 84 % / 73 %.
- `cutSequence(sheetLayout)` → ordered guillotine cuts.
- `assemblySteps(cabinetType)` → 6 standard steps (sides + bottom, top rails, back in groove,
  shelves/runners, hinges/door, adjust + legs) with parts per step.
- Step pictures: render camera presets of the cabinet with R3F in the browser (exploded offsets);
  until ready show the design placeholder. Cache rendered images in Storage as webp.

## Data
Workshop stage per order may exist already; else add `production_stage` + stage history
(show SQL first). Parts are computed, not stored (store only the order snapshot).

## Done when
From an approved order the workshop sees parts, labels, sheet plans with cut order and assembly
steps for every cabinet without any manual calculation; numbers equal the BOM (no prices anywhere); tests for
buildParts, nestSheets and cutSequence; checks + build green; commit; report.
