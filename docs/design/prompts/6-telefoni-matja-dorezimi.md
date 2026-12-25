# Prompt 6 · Phone screens: on-site measurement and handover

Read `docs/design/prompts/00-rules.md` first.
Design files: MatjaTelefon, Dorezimi. Phone layout 390 px, no desktop shell, big buttons,
bottom action bar. Routes e.g. `/m/matja/[projectId]` and `/m/dorezimi/[orderId]`, staff login.

## Screens
1. **MatjaTelefon (M1 · Matja në vend)** – NO laser meter, NO Bluetooth.
   - Header "Matja në vend", hint "Shkruani masat mur për mur, në milimetra".
   - Mini plan of the room shape with walls A–D; active wall highlighted.
   - Card for the active wall: label "Muri D · gjatësia", big numeric input (`inputmode="numeric"`,
     thousands with a space, unit "mm"), height, and the check line against the opposite wall:
     difference ≤ 5 mm → green "dhoma del e drejtë"; more → amber warning with the difference.
   - "Diagonalet e dhomës (2 masa)" → squareness check.
   - "Shto pengesë" (door, window, water, drain, socket, radiator, column, beam) with position.
   - "Bëj foto" per wall/obstacle (camera input, compress in browser to webp ≤ 1600 px).
   - "Mos harro" checklist chips: Prizat dhe çelësat, Uji dhe shkarkimi, Ventilimi / oxhaku, Gazi,
     Diagonalet e dhomës (2 masa).
   - Offline-safe: keep the draft in localStorage (wrapped in try/catch) and sync when online;
     show "Ruajtur në telefon" / "Dërguar".
   - Saving writes the room dimensions and obstacles used by Main/Dyer (prompt 2) and marks the
     checklist item "matjet të konfirmuara" for KontrolliPara (prompt 4).
2. **Dorezimi (Q · Dorëzimi · <klienti>)** – handover by the installer: checklist of delivered
   items (cabinets, Banaku, hardware, appliances fitted), "Foto të punës së kryer" (several photos,
   compressed), remarks / small fixes list, client signature (canvas, "Pastro"), date/time.
   Saves to the project timeline, shows in the client portal (prompt 7) and closes the order stage.

## Logic (pure, tested)
- `parseMm(input)` (accepts "3 201", "3201", "320,1 cm" → 3201), `checkOppositeWalls`,
  `checkDiagonals` (squareness tolerance from settings, default 5 mm).

## Data (show SQL first)
Reuse room tables for dimensions/obstacles. Photos in Storage under project folder with signed URLs.
Handover: reuse documents/timeline or add `handovers` (order, items jsonb, signature path,
signed_at, signed_name). RLS + SQL tests.

## Done when
An installer can measure a room on the phone with typed millimetres, take photos, work offline,
and the plan opens prefilled on desktop; handover with photos and signature appears in the project;
checks + build green; commit; report.
