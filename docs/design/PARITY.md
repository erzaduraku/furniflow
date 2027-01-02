# Design parity audit

Audited 2026-12-27 on `main` at `f02a027` (after PR #20), against design version 1798383869-beac.

**How it was checked.** The app ran locally on an empty database with seed data (5 projects: waiting for the client, in production,
changed after approval, being designed, new). Each route was captured in Chrome next to its artboard: 1440 px for staff, 1280 px for the
kitchen steps (the artboard's width), 390 px for client and phone.
Differences that only come from the seed data (names, dates, amounts, room size) are left out.

**"Extra in the app"** is for information only: everything in that column stays.

**Severity:** ❌ screen missing · 🔴 important parts missing · 🟡 smaller differences · 🟢 matches

## On many screens

| # | Problem | Where | Phase |
|---|---|---|---|
| G1 | **Wall letters.** The app uses A top, **C right, D bottom**, B left. It must be A top, B left, **C bottom, D right**. The order is `LETTERS` in `lib/kitchen/room-shapes.ts`. The name is also saved with each room (`walls.name`), so a migration clears the generated names (`Muri A`–`Muri H`) and the letter is computed; names typed by users stay. Inner walls of L and U rooms keep E–H, clockwise from A | Main, Dyer, Kuzhina, Gatshme, Pershtate, Rregullo, Këshilltari, film texts | 2 |
| G2 | **English money format** `€5,120.00`; must be `5.120,00 €` (`features/projects/format.ts`) | Projekti, the client's offer page | 2 |
| G3 | Fixed in fix/shell-and-settings. **English text** "Toggle Sidebar" (tooltip and screen reader) | Every staff page, the client's offer page | 2 |
| G4 | Times shown as "14:44 UTC" instead of local time | PortaliStafi | 2 |
| G5 | Thickness written twice or contradicting: "Iverica e bardhë 18 mm 16", "Lesonit 3 mm 8" | Porosia, Prerja | 2 |
| G6 | No WhatsApp / Viber / SMS / Kopjo linkun card with ready message | Oferta, Ndryshimi, PortaliStafi | 4 |
| G7 | "me TVSH" is missing next to the price | Oferta, Portali, KlientiBallina, KlientiMiratimi | 4, 6 |
| G8 | Status chip says "Miratuar" while the order is in production; must be "Në prodhim" | Projekti, Klientet | 2 |
| G9 | React hydration error in the browser on load; cause not found yet | Client's offer page, `/production/[id]` at 390 px | 6, 8 |

## Prompt 1 · Shell and lists

| Screen | Route | | Missing | Wrong text / English | Order / layout | Extra in the app | Phase |
|---|---|---|---|---|---|---|---|
| Hyrja | /login | 🟢 | – | – | – | – | – |
| Ballina | / | 🟡 | Kitchen summary under the project name ("Kuzhinë L · 3.2 × 2.45 m"); the app shows client and code | – | – | Second "+ Projekt i ri" button; card "Presin miratimin e klientit" | – |
| Projektet | /projects | 🟡 | Legend under the table: `Shiriti te "Hapi" tregon 6 fazat: …` | Date "08.01.2027" instead of "23 dhj" | – | Tab "Arkivi"; second search field; second "+ Projekt i ri" | 2 |
| Klientet | /customers | 🟡 | First client is not opened by itself; the right side is empty until a click | Chip, see G8 | – | Second search field | 2 |
| Kalendari | /calendar | 🟢 | – | – | – | ‹ Sot › and week title; weekend day when it has events | – |
| Cilesimet | /admin | 🟡 | Tab "Integrimet AI" (feat/ai-integrations) | – | – | Card "Hapësira"; "Ruaj" and the note about new cabinets in the standard card | – |

## Prompt 2 · New project and kitchen steps

| Screen | Route | | Missing | Wrong text / English | Order / layout | Extra in the app | Phase |
|---|---|---|---|---|---|---|---|
| ProjektIRi | /projects/new | 🟡 | Label "Kërko klientin" above the field (app: only a placeholder); clients are listed only after typing | – | "Anulo" stands next to the main button instead of on the left | Field "Ora" | 2 |
| Projekti | /projects/[id] | 🟡 | "Kuzhinë L" in step Dizajni; handle type in the approved design line | "Si e sheh klienti ›" → "Portali i klientit ›"; "Plani i pllakave (CSV)" → (PDF); G2, G8 | – | Takimet, "Më shumë për projektin", "Printo për punëtorinë". Step Dizajni of a kitchen opens the wizard; "Hap në 3D" the editor. "Hapi tjetër" has states for a client's request, an empty kitchen, no offer, no total and ready to send | 2 |
| Main | …/dhoma | 🔴 | **"Ishull në mes të dhomës?"** (Pa ishull / Me ishull), island on the plan with clearances, warning when the room is too narrow | G1 | "Dritarja 1200" covers "Muri A" | Floor area and ceiling text; measurements for C and D | 3 |
| Dyer | …/dyer | 🔴 | **"Tërhiqe në plan" cards** (Derë, Dritare, Ujë / shkarkim, Tjetër) with drag and drop and the preview "Lëshoje këtu · Muri B". List "Në këtë dhomë" with "e zgjedhur". Resize handles, clickable measurements, small toolbar (Parapeti, Kopjo, Fshi). Wall names on the plan. Hint "Pa maus: …" | G1 in "Muri A lart · Muri B majtas · Muri D poshtë" and "Dera · Muri D" | Old "+ Derë / + Dritare / + Ujë / + Tjetër" buttons | – | 3 |
| Kuzhina | …/kuzhina | 🟡 | Kitchen pictures (app draws plans); 3D picture beside the plan (app: only behind "Shiko në 3D") | – | Cabinet names cover each other and the dashed uppers | One screen for card, shape, walls and finishes, built from the prompt; 24 ready kitchens with a shape and a look filter (the design shows 4); the repo's design file is the older one, not compared in the browser | 2 |
| Gatshme | → …/kuzhina | – | Merged into Kuzhina; the old address redirects | – | – | – | 2 |
| Pershtate | → …/kuzhina | – | Merged into Kuzhina; the old address redirects | – | – | – | 2 |
| Rregullo | …/rregullo | 🟡 | "AI · Groq" chip and the line "Rregullat i kontrollon FurniFlow, Groq i shpjegon." | "Vazhdo: përfundo →" → "Vazhdo: 3D dhe materialet →"; tab "Muri C" for the right wall (G1) | Opens on "Plani", must open on "Muri A" with a cabinet selected; advice order must be MIRË, KUJDES, MË MIRË; hood and oven not drawn on the wall. Direct tools (prompt 8, part 1) go beyond the artboard: see INDEX.md; "Shto" (part 2A) too; full appliances came with part 2B; end panels, the dishwasher front and the L-shaped corner with a folding door and floating shelves with part 2C | – | 2 |
| Perfundo | …/perfundo | 🟡 | Këshilltari line in "Kontrolli" | "kantimi dhe hekurishtet" → "kantimi dhe pajisjet" | – | Warning for a worktop without a material; "Dërgoja klientit për miratim" saves first and is off without cabinets; workshop rows from the saved data (prompt 11.2) | 2 |

## Prompt 3 · Editor and 3D (`/projects/[id]/rooms/[roomId]/furniture`)

| Screen | | Missing | Wrong text / English | Order / layout | Extra in the app | Phase |
|---|---|---|---|---|---|---|
| Editori | 🔴 | Hint "Muri A lart · B majtas · C poshtë · D djathtas"; visible "✓ Ruajtur"; drawn 2D plan with wall names and snap text (app shows the 3D model from above) | – | Must be full screen; the app keeps sidebar and top bar, so **the toolbar covers undo/redo and runs off the right edge at 1440 px** | "Krijo filmin e kuzhinës", "Hekurishtet" in the toolbar | 7 |
| Dizajni3D | 🔴 | **"Prezanto klientit"**, **"Puna / Pamje reale"**, "Shfaq" (Muret, Tavani, Masat, Tavolina dhe dekori), colour swatches for Frontet, Banaku, Dyshemeja, "Të gjitha 31 pllakat Evora ›", "Vetëm disa pjesë ›", **"Ruaj si variant dhe prezanto"** | – | Cabinet library stays open and makes the 3D small; walls hide the kitchen from the start angle | – | 7 |
| Materialet | 🟡 | Tabs Fronte / Banaku / Trupi with swatches directly in the panel (app: extra click on "Zgjidh materialin"); "Mbaro"; note on what the material changes | "Anësoret e dukshme" also picks sides that are **not** exposed (from the earlier status table, not re-tested) | The panel is pushed off the right edge after selecting | – | 2 (exposed sides), 7 |
| Hekurishtet | 🔴 | **Pictures on the option cards**; realistic preview; "Prezanto klientit" | **English:** "Hinges (not selected)", "Legs (not selected)", "Drawer runners (not selected)"; "Vetëm 0 të zgjedhurat"; "320 mm te 90 cm" → "80 cm" | List floats over a small 3D instead of two cards | "Mbaro" | 2 (texts), 7 |

## Prompt 4 · Offer and approval

| Screen | Route | | Missing | Wrong text / English | Order / layout | Extra in the app | Phase |
|---|---|---|---|---|---|---|---|
| Oferta | /quotations/[id] | 🔴 | **Send card** (G6) with the client's name and phone; "Me TVSH. E shkruan admini; klienti sheh vetëm këtë shumë."; "Vlen 30 ditë"; "Shiko çdo pjesë (Profesional) ›"; chips "nga dizajni" / "manual"; rows "Puna dhe montimi" and "Transporti" | "Çka përfshihet vjen nga dizajni. Çmimin e shkruan ti." → "E krijuar vetë nga dizajni. Ndrysho vetëm atë që duhet."; "+ Shto rresht" → "+ Shto rresht (tekst)"; "Menteshat: Mentesha (pa zgjedhur)" reaches the client | Must be 5 grouped rows (Kabinetet, Banaku, Kantimi dhe pajisjet, Puna dhe montimi, Transporti); the app has a flat list of 9 | Discount, conditions, notes, "Veprime të tjera", Versionet, Historia | 4 |
| Ndryshimi | /projects/[id]/ndryshimi | 🔴 | **Price field for the new version** with "e shkruan admini" (app sends you to the offer); "Afati i montimit: …"; **send card** (G6); "Vazhdon vetë kur klienti ta nënshkruajë versionin …"; kitchen picture ("Ende pa foto 3D") | Banaku shows "pa material · 5.65 m" on **both** sides, so the change is not visible | "Totali i miratuar / Totali i ri" under the table → row "Çmimi total" inside it | – | 2 (texts), 4 |
| KontrolliPara | /projects/[id]/kontrolli | 🟡 | Progress bar and "2 mbeten para prodhimit" | "Prodhimi nis vetëm kur gjithçka është gati." → "Asgjë nuk pritet pa i kaluar këto 5 kontrolle. …" | – | Sixth check "Materialet dhe hekurishtet"; "Mbetja" | 2 |
| Porosia | /production/[id] | 🟡 | – | **English:** "Natural oak decor 38 · White melamine 18" under "Nga dizajni i miratuar"; "m2" → "m²"; G5 | – | Komponentët, Materialet, Hekurishtet, "Datat dhe njerëzit", "Detaje dhe menaxhim" | 2 |

## Prompt 5 · Workshop

| Screen | Route | | Missing | Wrong text / English | Order / layout | Extra in the app | Phase |
|---|---|---|---|---|---|---|---|
| Punetoria | /production | 🟡 | Initial of the responsible person not verified (seed order has none) | – | – | "Lista e porosive"; progress "Prerja · 22%" | – |
| SiTaBesh | …/pjeset | 🟡 | Screws and connectors (Konfirmat, Vida, Mbajtëse rafti) | Names "Dyer 40" → "Kutia poshtë me derë 40"; "Mentesha (pa produkt të zgjedhur)" | Part numbers in the table without the green circle | Column "Fija"; thickness in the measurements | 2 |
| Prerja | …/prerja | 🟡 | "Zmadho pllakën" | "90.8%" → whole number; G5 | – | m² of waste per material | 2 |
| Montimi | …/montimi | 🟢 | – | Same short names as SiTaBesh | – | Small pictures of the 6 steps | – |

## Prompt 6 · Phone, staff

| Screen | Route | | Missing | Phase |
|---|---|---|---|---|
| MatjaTelefon | none | ❌ | **Whole screen:** measuring wall by wall in mm, check against the opposite wall, wall list A–D with what stands on each, "Mos harro" checklist, photo per wall, "Shto pengesë", "Dërgo në zyrë →" | 8 |
| Dorezimi | none (`/production/[id]` opens) | ❌ | **Whole screen:** "Montimet e sotme", handover checklist, damaged part as an open task, photos of the finished work, client's signature, "Përfundo dorëzimin". The long order page is shown instead (G9) | 8 |

## Prompt 7 · Client

| Screen | Route | | Missing | Wrong text / English | Order / layout | Extra in the app | Phase |
|---|---|---|---|---|---|---|---|
| Portali | /portal | 🟡 | "montimi dhe transporti" in "Çfarë përfshihet"; "me TVSH" | "Projektet tuaja" when there are several projects (one project not captured) | – | Bell, "Dil"; several projects under each other | 6 |
| **PortaliStafi** (new) | /projects/[id]/client | 🔴 | **Send card** (G6) and "Dërgo prapë"; "Bëje ndryshim" / "Përgjigju" on every request (app: status form); numbered requests with place; "Si e sheh klienti" per version; count "1 e hapur · 1 e zbatuar" | "Shfaqen vetëm ofertat që i janë dërguar klientit." → "… që janë gati për klientin."; G4 | Page is about twice as long | "Regjistro vendimin", Ftesat, Ecuria, film button | 4 |
| KlientiFilmi | …/ec-brenda | 🟢 | – | – | First picture stands very close to the cabinets, not "e gjithë kuzhina" | "Dua ndryshim këtu" (from the design's note) | 6 |
| KlientiBallina | …/detajet | 🟡 | Workshop name in the header; "me TVSH"; "Fotot · 6" (app has 5); the film must exist, otherwise no Fotot card | – | – | "Hap ofertën", message card, notes list | 6 |
| KlientiShenim | …/shenim | 🟡 | Several notes sent together ("Dërgo 2 shënimet"); earlier notes as numbered pins; "Prekët këtu: banaku" not verified (picture was not tapped) | Status "Dërguar" → "Në shqyrtim" | – | Card "Shënimet e dërguara" | 6 |
| KlientiMiratimi | …/mirato | 🔴 | **Signature** with "Pastro"; checkboxes "Kam parë planin me masa" and "Kam parë materialet dhe ngjyrat"; "Çfarë përfshihet"; picture; "Gjithsej me TVSH"; warning "Pas miratimit fillon prodhimi. …" | "Mirato" → "Mirato dhe dërgo" | – | "Kërko ndryshim", "Nuk e pranoj" | 6 |
| KlientiPorosia | none (…/detajet opens) | ❌ | **Whole screen:** progress in %, installation date, "Shto në kalendar", 5 dated steps, "Para montimit", "Telefononi punëtorinë". The app only shows "Ku jemi" | – | – | – | 6 |
| KlientiVersionet | none (/portal/quotations/[id] opens) | ❌ | **Whole screen:** versions A and B with picture and price, comparison table, "Vazhdo me versionin B". The offer page opens **inside the staff shell** (G2, G3, G9) | – | – | – | 6 |
| Prezantimi | none | ❌ | **Whole screen:** full-screen presentation, A/B switch, "Ec brenda", "Ruaj foto", "Dërgoja klientit për miratim", "Mbyll prezantimin" | – | – | – | 6 |
| EcBrenda | editor → 3D → Ec brenda | 🟡 | Small plan with your position; aiming point | Eye height 1650 mm → 160 cm; "Dil nga ecja" → "Dil (Esc)" | Must be full screen; app keeps the staff shell and a large settings panel over the picture | Sliders for speed and eye height | 6 |

## Staff users

| Screen | Route | | Missing | Phase |
|---|---|---|---|---|
| Perdoruesit | /admin, tab Përdoruesit | 🔴 | "Ekipi · 5 veta" table with last login and status; "Ndrysho", "Dërgo prapë", "Aktivizo"; **form "Shto punëtor"** with role and "Krijo ftesën"; **table "Çka sheh secili rol"**. The app has a read-only list and only two roles (Administrator, Punëtor) instead of four (Admin, Dizajner, Punëtor në punëtori, Montues) | 5 |
| FtesaPunetorit | none | ❌ | **Whole screen:** welcome with name and role, choose password twice, "Çka do të shohësh", "Ruaje dhe hyr". `/invite/[token]` is for clients and opens the login page when signed out | 5 |

`Harta` is a flow map, not a screen. `Cmimet` is no longer in the design; `/admin/pricing` stays in the code. It holds workshop settings only: FurniFlow calculates no prices, the admin types every offer total (decision 2027-01-02).

Prompt 11.3 (2027-01-02) built the send card (G6) on Oferta and PortaliStafi, not yet on Ndryshimi; differences: sending is for admins only, the card first prepares the link and then shows the apps, rows 4 and 5 of the offer are marked "manual". Not compared in a browser.

## Found on the way, not a design difference

- With the starter catalog, a kitchen made in the steps had production errors (no sheet sizes, no hinges, runners, legs or edge banding
  chosen; drawer sides 16 mm against an 18 mm material), and the offer could not be created from it. The seed data works around this.
  Not checked on the live database.
- On a project changed after approval, "Dërgo në punëtori" on the project page still looks available while Kontrolli shows 0 of 6.
  Not clicked, so it is not known whether the server refuses it.

## Not checked

- Dialogs, error states and empty states, unless named above; saving, sending and signing were not tried.
- Editori with a cabinet selected (Banaku row and the KUJDES card), and dragging in the editor.
- The design's 3D pictures: they do not load outside the design tool, so picture content could not be compared.
- Real phones, the live site and L/U-shaped or island rooms.

## Phases

| # | Branch | Status |
|---|---|---|
| 1 | fix/open-offer-and-new-quotation | done, merged as PR #20 |
| 2 | fix/wall-letters-and-texts | in review |
| 3 | feat/room-drag-drop | open |
| 4 | feat/offer-whatsapp | open |
| 5 | feat/staff-users | open |
| 6 | feat/client-phone-parity | open |
| 7 | feat/3d-present | open |
| 8 | feat/6-phone-measure-handover | open |
