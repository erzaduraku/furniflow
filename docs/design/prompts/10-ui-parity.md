# Make the app look and work like the design

Save this file as `docs/design/prompts/10-ui-parity.md`. It has eight parts. Each part is one session, one branch and one PR.
Do only the part I name, then stop.

Read `docs/design/prompts/00-rules.md` first. The app was compared with the live design on 2026-12-31 on `main` at 1283df4,
side by side in Chrome with a fresh local database. Confirm each point before you change it. My live data may differ.

## Before Part 1: refresh the design copy

`docs/design/artifact/` is older than the live design. I will unpack `dizajni-2026-12-31.zip` there. Delete `Gatshme.dc.html` and
`Pershtate.dc.html` if they are still there; they are merged into `Kuzhina`. If
`Integrimet.dc.html`, `Showroom.dc.html` or "Integrimet AI" in `Cilesimet.dc.html` is missing, stop and ask me for them.
Commit the refreshed files together with Part 1 and add the new rows to `docs/design/INDEX.md`.

## Rules for all parts

1. The design decides layout, order, texts and states. Real data replaces sample names and numbers.
2. Things listed under "Keep" stay, even though the design does not show them.
3. Fix a shared difference in the shared component, not on each page. Do not hand-edit `components/ui/`.
4. Touch targets stay at least 44 px, also where the design draws 40.
5. No change to prices, permissions or RLS unless the part says so. Show me the SQL and wait for my OK before `db push`.
6. UI texts in Albanian, in the feature's `labels.ts`.

**Order.** Parts 1 to 3 first. Part 4 must be merged before Part 1 of `8-design-tools.md`, because both change step Rregullo.

---

## Part 1 · Shell and Cilësimet (`fix/shell-and-settings`)

**Shell** (`app-sidebar.tsx`, `app-header.tsx`)

| Element | Now | Design |
|---|---|---|
| Menu icons | 16 px | 20 px |
| Menu items | 8 px side margin, 8 px padding, no gap, weight 400 | 14 px side margin, 12 px padding, 4 px gap, weight 500, colour `ink-2` |
| "+ Projekt i ri" in the menu | 44 px, 14 px text | 46 px, 15 px text, 18 px above it |
| Search | starts after the menu button, 44 px, 14 px text | starts at the content edge, 460 px wide, 46 px, 15 px text |
| Search placeholder | "Kërko projekte, klientë, oferta…" | "Kërko projekt, klient, ofertë…" |

- Show the menu toggle only below 1280 px, where the menu collapses by itself. Keep the rail.
- The shadcn sidebar still has "Toggle Sidebar" in English for screen readers. Fix it without editing `components/ui/`.
- Do not add "Showroom" to the menu yet. It comes with the Showroom itself.

**All tabs.** The grey tab bar goes the full width of the page. On a phone it still scrolls.

**Materialet**

- Order: boards (body and front), back panel, worktops, edging, profiles, other. By name inside a group. Today 31 Evora
  worktops come before the white board.
- "Lloji" in this table: Pllakë, Shpinë, Banaku, Kantim, Profil, Tjetër. Keep the stored categories.
- Column titles 12 px uppercase, names bold, row lines from edge to edge, "Madhësia" muted, as in the artboard.
- The right card is "Standardi i punëtorisë" with the text line and two editable fields, "Kantimi standard" and "Lartësia e
  këmbëve", and the note about the price. Save them per firm. They apply to new cabinets only; never change saved cabinets.
  This needs columns in `workshop_settings`: show me the SQL. Read where `CONFIG_DEFAULTS` is used first, and tell me if the
  value cannot reach the engine without a wide change.

**Punëtoria and Oferta** have no drawing in the design, only tab buttons. Use the same cards, 46 px fields and buttons as
Materialet.

- Punëtoria: the read-only list Trupi, Frontet, Banaku, Bazamenti, and the card "Hapësira". The two editable fields stand
  only under Materialet; do not show the standard card twice.
- Oferta: show company, currency, TVSH, validity and conditions. Show the seven fields for automatic calculation (margin,
  labour, minutes, installation, transport) only when `isAutoPricing` is true. Hidden values must not be cleared on save.

**Done when** Materialet matches `Cilesimet.dc.html` at 1440 px and works at 390 px.

---

## Part 2 · Integrimet AI (`feat/ai-integrations`)

The code exists: git bundle `D:\furniflow\ai-integrations.bundle`, branch `feat/ai-integrations`, commit 418c221. Do not write
it again. If the file is missing, stop and ask. Fetch it, branch from an up-to-date `main`, cherry-pick the commit. A test merge
showed one conflict, in `features/settings/labels.ts`.

- Remove `llama-3.3-70b-versatile` from `providers.ts`; Groq shut it down. Check the other model names on the providers' pages.
- Compare the tab with `Integrimet.dc.html`, both cards and "Si ruhen çelësat".
- Its migration and the variable `AI_KEYS_SECRET` need my OK. Tell me exactly where to set the variable.

When this is merged, skip the "Start with the existing AI code" step in Part 3 of `8-design-tools.md`.

---

## Part 3 · Përdoruesit and the worker's invitation (`feat/staff-users`)

Unfinished, untested code exists: `D:\furniflow\staff-users.bundle`, branch `feat/staff-users`, commit 67b75db. Use it as a start.
A test merge conflicts in `admin/page.tsx`, `features/settings/labels.ts` and `features/settings/queries.ts`: keep what `main` has for
Materialet. Rename its migration to a newer timestamp; the Showroom draft uses the same one, `20261227140000`.

Design: `Perdoruesit.dc.html`, `FtesaPunetorit.dc.html`, `Hyrja.dc.html`.

- Team table with initials, last login, state and action; form "Shto punëtor"; link card with WhatsApp, Viber, SMS and Kopjo.
- Still missing in the draft: change of role, link for a new password, and the table "Çka sheh secili rol".
- Login with email or phone. A phone number is only a login name; no SMS is sent.
- An admin cannot deactivate or demote themselves or the firm's last admin. A deactivated user loses access at once.

**Roles.** The design has four: Admin, Dizajner, Punëtor në punëtori, Montues. The code and RLS have two staff roles.
First write the exact table of who may read and change what, for each role, and list the policies you must change.
**Stop and wait for my OK.** Then do it in the database, not only by hiding menu items, with a SQL test per role.
If it makes the PR too big, ship the invitation with the two present roles first and propose the roles as the next PR.

---

## Part 4 · Kitchen steps (`fix/kitchen-steps-parity`)

**All steps**

- `room-plan-canvas.tsx` (steps 1 and 2) draws text in Inter. Use Archivo, loaded before the canvas draws.
- The right panel in steps 3 to 5 is 380 px (`StepLayout`); the design has 340.

**1 Dhoma.** In an L room the label "Tavani 2600 mm" covers a wall. Place floor labels inside the room for L and U.

**3 Kuzhina**

- The card says "Përshtatet: 1 ndryshim" while the list below shows 5 changes. Both must come from the same count.
- "Ku shkojnë" shows "Vetë". It must show the chosen wall: "Muri A · e zgjedh sistemi".
- Add under "Ndrysho çfarë të duash": "Plani ndryshon menjëherë. Zgjedhjet mbeten edhe nëse merr një kuzhinë tjetër."
- "Çfarë ndryshoi që të hyjë" is a grid of up to 4 columns, not one long list.
- Keep: Zhbëj, Modaliteti profesional, and the extra colours.

**4 Rregullo**

- `wall-elevation.tsx` ignores the kitchen's finishes: fronts are always grey and the worktop always brown, also for Arra and
  Marvel. Draw the real front and worktop colours; the text and lines must stay readable on dark fronts. The selected cabinet
  keeps its colour and gets the green border.
- Handles are drawn also for "Pa doreza". Draw the cabinet's real handle type.
- `adjust-panel.tsx` offers 4 colours. Offer the same 6 as step 3 and mark the current one.
- "gjithë kuzhina" is ticked when the step opens, as in the design. One click on Zhbëj takes the change back.
- Leave out the "AI · Groq" chip until Part 2 is merged and a key is saved.

**Moving to Phase 3 of PARITY.md:** island in step 1 and "Tërhiqe në plan" in step 2 are a larger job. Do them next in
`feat/room-drag-drop`: cards to drag for Derë, Dritare, Ujë and Tjetër, a preview "Lëshoje këtu · Muri B", handles to resize,
clickable measurements, the small bar Parapeti / Kopjo / Fshi, wall names on the plan and the keyboard hint. Then remove the
four old "+" buttons.

---

## Part 5 · A new workshop gets a clean cut list (`fix/starter-catalog-production`)

On a fresh database, an unchanged ready-made L kitchen (3200 × 2450 mm) gives 28 blocking errors. Përfundo then says
"mungojnë të dhëna" and nothing more. Reproduce it in a test first. Causes:

| Cause | Detail |
|---|---|
| No hinges, runners or legs | `hardware_items` is empty in the starter catalog. The import screen `/admin/pricing` returns "Faqja nuk u gjet" when `isAutoPricing` is false |
| Drawers | Sides are calculated at 16 mm and bottoms at 8 mm; the standard materials are 18 mm and 3 mm |
| Worktop | Calculated at 38 mm; Evora is 12 mm in the catalog and has no sheet size |
| Wrong "gati" | `isMaterialReady` calls a worktop without a sheet size ready, but production blocks on it |

- Ask me these questions in one list before you change anything: drawer material and thickness, worktop thickness and slab size,
  and the standard hinge, runner and leg. Do not guess products or measurements.
- Give the hardware import a place that also opens without automatic prices, for example in Cilësimet › Materialet.
- Përfundo names the missing groups in Albanian with a link to the place that fixes them, not a list of 28 lines.
- Do not lower an error to a warning only to make it green.

---

## Part 6 · Full-screen editor and 3D (`feat/3d-present`)

Design: `Editori`, `Dizajni3D`, `Materialet`, `Hekurishtet`, `Prezantimi`.

- The editor opens without the menu and the app header, with one top bar as in the design. Today the page is 1508 px wide on a
  1440 px screen, undo and redo lie on top of "Ec brenda", and a second bar holds only "Vazhdo: përfundo →". The shell's own
  sizes also changed: the editor still counts on a 3.5 rem header and `md:-m-6`, but the header is 70 px and the page padding is
  larger. Fix `editor-skeleton.tsx` too.
- Top bar: back with the project name, Plani / 3D / Ec brenda, undo, redo, "✓ Ruajtur", "Vazhdo: përfundo →", "Më shumë". Move
  "Krijo filmin e kuzhinës" and "Hap ofertën" into "Më shumë".
- "Plani" is a drawn plan with cabinet names, widths and wall names. Reuse `kitchen-plan.tsx`. Today it is the 3D model from above.
- In 3D the library closes. Left: Kamera and Shfaq (Muret, Tavani, Masat, Tavolina dhe dekori). Right: swatches for Frontet,
  Banaku, Dorezat, Dyshemeja. Walls in front of the camera are hidden from the first view.
- "Prezanto klientit" opens `Prezantimi`. "Ruaj si variant dhe prezanto" needs saved variants: propose the data model first.
- "Puna / Pamje reale" only after Part 2; its code is in that commit.
- Hekurishtet: pictures on the option cards, and the example front in the kitchen's real colour.
- Check at 1024, 1280 and 1440 px: no horizontal scroll, nothing overlaps.

Split this into two PRs if it passes about 60 files: first the layout, then the presentation.

---

## Part 7 · Offer and sending by WhatsApp (`feat/offer-whatsapp`)

Design: `Oferta`, `Ndryshimi`, `PortaliStafi`.

- A new offer is filled from the design at once. Today it opens with "Ende bosh. Merri nga dizajni.", although Përfundo says it
  fills itself. `quotation-actions.ts` fills it only from current manufacturing data without blocking errors, so merge Part 5
  first. Then calculate that data when the offer is created. If it is still blocked, name the reason; never invent a quantity.
- Five grouped rows: Kabinetet, Banaku, Kantimi dhe pajisjet, Puna dhe montimi, Transporti, with "nga dizajni" or "manual".
- One shared send card for the three screens: client's name and phone, WhatsApp, Viber, SMS, "Kopjo linkun" and the ready
  message. It opens the user's own app; FurniFlow sends nothing by itself. Use the present invitation link and its expiry. If a
  link that opens without a password needs new access rules, stop and show me the plan.
- The price and "Me TVSH. E shkruan admini; klienti sheh vetëm këtë shumë." stand at the top of the right card.
- Discount, conditions, notes, "Veprime të tjera", Versionet and Historia go together under a closed "Më shumë".
- PortaliStafi: "Bëje ndryshim" and "Përgjigju" on each request; Ecuria closed at the bottom; buttons 46 px.
- Ndryshimi: the price field for the new version.

---

## Part 8 · Remove what is extra (`chore/remove-extras`)

Remove. Search for each one first; if something still uses it, keep it and tell me.

- The second "+ Projekt i ri" button on Ballina and Projektet.
- The route `/workspace`. It is an empty page and no link opens it. Redirect to `/` and fix the comment in `navigation.ts`.
- Unused components: `customer-pagination`, `customer-filters`, `customer-table`, `project-table`, `project-filters`,
  `project-pagination`, `project-modules`, `client-activity-card`.
- For kitchens: the link "Mobiliet" under "Më shumë për projektin". Keep the route for other project types.

Change: "Dhomë e re" with type Kuzhinë opens the five steps, not the old room editor.

Keep: Arkivi, the search fields on Klientët and Projektet, ‹ Sot › in Kalendari, "Ora", Takimet, "Hapësira", "Lista e porosive",
the sixth check in Kontrolli. Delete no data, tables or migrations.

---

## Not in this file

- Showroom: draft in `showroom.bundle`; it needs its own prompt.
- Client's phone (Mirato, Ndjek porosinë, Versionet) and the measuring and handover phone screens: phases 6 and 8 in `PARITY.md`.
- Direct design tools, component library, AI designer: `8-design-tools.md`. SketchUp: `9-sketchup-import.md`.
- Archive and permanent delete: `prompt-delete-clients-projects.md`.

## At the end of every part

Open each changed screen next to its artboard at 1440 px (steps at 1280, phone at 390) and list what still differs. Update the rows in
`PARITY.md` and `INDEX.md`. Run `check:quiet`, `build` and `furniflow-reviewer`. Say what you did not test. Then ask me exactly:
"Push and open PR?"
