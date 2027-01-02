# FurniFlow design – index

Source of truth: `docs/design/artifact/*.dc.html` (copied from the design canvas
https://claude.ai/artifact/JCjSKXDrMutJZyQnNwTbpF on 2026-12-31).
Older design copies elsewhere in `docs/design/` are superseded by this folder.
The current style (forest green, Archivo with width axis, radius 6 / 8 / 10, condensed measurement numerals) lives in
`app/globals.css`; it replaces the colours, radii and font listed in `prompts/1-baza-dhe-listat.md`.

How to read a `.dc.html` file:
- It is plain HTML + inline CSS. Ignore `support.js`, `<x-dc>`, `<helmet>`, `<sc-if>` and `{{ ... }}`
  bindings: they are the design tool's runtime. `<sc-if>` blocks are alternative states of the same screen.
- `<img src="/_blob/...">` are render placeholders that only load inside the canvas. In the app these
  images come from Supabase Storage (renders made in the staff browser). Use a neutral placeholder box.
- Links like `href="Projekti.dc.html"` show navigation between screens.
- `canvas.json` holds artboard titles, sizes and the notes shown next to the screens.

## Screens per prompt

| Prompt | File | Title in the design |
|---|---|---|
| 1 | Hyrja | L · Hyrja |
| 1 | Ballina | A · Ballina |
| 1 | Projektet | G · Projektet |
| 1 | Klientet | H · Klientët |
| 1 | Kalendari | I · Kalendari |
| 1 | Cilesimet | K · Cilësimet |
| 2 | ProjektIRi | B · Projekt i ri |
| 2 | Projekti | C · Qendra e projektit |
| 2 | Main | 1 · Dhoma |
| 2 | Dyer | 2 · Dyer & dritare |
| 2 | Kuzhina | 3 · Kuzhina |
| 2 | Rregullo | 4 · Rregullo + Këshilltari |
| 2 | Perfundo | 5 · Përfundo |
| 3 | Editori | Editori i mobilieve – i thjeshtuar |
| 3 | Dizajni3D | 6 · 3D dhe materialet |
| 3 | Materialet | 6b · Zgjedhja e materialeve (Ctrl + klik) |
| 3 | Hekurishtet | 6c · Hekurishtet: doreza, shina, mentesha, këmbë |
| 4 | Oferta | D · Oferta |
| 4 | Porosia | J · Porosia e prodhimit |
| 4 | Ndryshimi | N2 · Ndryshim pas miratimit (v2 → v3) |
| 4 | KontrolliPara | N3 · Kontrolli para prodhimit + pagesat |
| 5 | Punetoria | E · Punëtoria |
| 5 | SiTaBesh | M · Si ta bësh 1 · Pjesët dhe masat |
| 5 | Prerja | N · Si ta bësh 2 · Prerja |
| 5 | Montimi | O · Si ta bësh 3 · Montimi |
| 6 | MatjaTelefon | M1 · Matja në vend (telefon) |
| 6 | Dorezimi | Q · Dorëzimi te klienti (telefoni i montuesit) |
| 7 | Portali | F · Portali i klientit (telefon) |
| 7 | PortaliStafi | F2 · Portali i klientit (ana e stafit) |
| 7 | KlientiBallina | P1 · Kuzhina juaj |
| 7 | KlientiShenim | P4 · Kërko ndryshim me një prekje |
| 7 | KlientiMiratimi | P5 · Mirato |
| 7 | KlientiPorosia | P6 · Ndjek porosinë |
| 7 | KlientiVersionet | P7 · Zgjidhni versionin A ose B (me çmim) |
| 7 | Prezantimi | 7 · Prezantimi për klientin |
| 7 | EcBrenda | 8 · Ec brenda |
| 7 | KlientiFilmi | P8 · Hyrja e klientit: ecje në kuzhinë (linku hapet këtu) |
| ai-integrations | Integrimet | K5 · Integrimet AI |
| showroom | Showroom | S1 · Showroom: publiko një model me një klik |
| showroom | ShowroomDetajet, ShowroomKerkesa, ShowroomKerkesat, ShowroomMaterialet, ShowroomModeli, ShowroomPamja, ShowroomPublik, ShowroomReale | The other Showroom screens; titles in `canvas.json` |
| staff-users | Perdoruesit | K3 · Përdoruesit: admini shton punëtor |
| staff-users | FtesaPunetorit | K4 · Punëtori hap ftesën (telefon) |
| all | Harta | Flow map: staff, client, workshop |

## Status (fill in during prompt 1, keep updated after every prompt)

Every screen was compared with the design in the browser on 2026-12-27; the full list of differences is in `PARITY.md`.

| File | Route | Status (done / partly / missing) | Gap |
|---|---|---|---|
| Hyrja | /login | done | Compared in the browser at 1440 px |
| Ballina | / | partly | Extra card "Presin miratimin e klientit"; rows open where the work is done (prompt 11.1) |
| Projektet | /projects | partly | "Të përfunduara këtë muaj" uses updated_at (no completion date stored) |
| Klientet | /customers, /customers/[id] | partly | Aligned to a render of the design |
| Kalendari | /calendar | done | Aligned to a render of the design |
| Cilesimet | /admin | partly | Tab "Integrimet AI" comes with feat/ai-integrations; "Kantimi standard" is a choice of the firm's edging and has a "Ruaj" button, which the artboard does not draw; tabs 44 px instead of 40; needs migration 20261231100000. Compared at 1440 and 390 px with sample data, not with a real account; Materialet links to the supplier list also without automatic prices, and a worktop without a slab size shows as incomplete (prompt 10.5) |
| Integrimet | — | missing | Comes with feat/ai-integrations |
| Showroom (all) | — | missing | Needs its own prompt |
| ProjektIRi | /projects/new | partly | Kitchen opens the wizard, other types the hub |
| Projekti | /projects/[id] | partly | No project photos in the app, so no photo documents. Kitchens continue in the wizard (Kuzhina when empty, Rregullo with cabinets); "Hap në 3D" opens the editor; "Hapi tjetër" follows the newest design version and shows the client's request (prompt 11.1) |
| Main | /projects/[id]/kitchen/[roomId]/dhoma | partly | No prefill from phone measurement (prompt 6) |
| Dyer | /projects/[id]/kitchen/[roomId]/dyer | partly | See PARITY.md |
| Kuzhina | /projects/[id]/kitchen/[roomId]/kuzhina | partly | One screen for ready-made kitchens, shapes, walls and finishes (replaces Gatshme and Pershtate); 3D is a toggle, not beside the plan. 24 ready-made kitchens (six per shape) instead of 4, with a filter by look, colour dots, and those that fit first |
| Gatshme | redirects to …/kuzhina | n/a | No longer in the design. Merged into Kuzhina; templates are data in lib/templates (not in the database) |
| Pershtate | redirects to …/kuzhina | n/a | No longer in the design. Merged into Kuzhina |
| Rregullo | /projects/[id]/kitchen/[roomId]/rregullo | partly | Fillers are real parts: selected in the plan or on the wall; gaps offer "Shto mbushës" / "Shto kuti". Not in the artboard: edges to pull with the size by the pointer, moving and Ctrl+copying in the plan, on the wall and in 3D, "Mat", "Ngjyros", ×2/×3/×4, several cabinets at once, the height of the upper row, the "?" list of keys, fronts drawn in their real colour. "Shto" (key A): search and cards (ready groups, cabinets with their own widths, appliances, decor, "Të miat" of the firm), a click puts a card in the first free place and a drag takes it to the wall; an empty kitchen can start there. "Panel anësor" on the free ends of a row (base, upper, tall, island) and "Front si kutitë" for a dishwasher; both are real parts that follow the row |
| Perfundo | /projects/[id]/kitchen/[roomId]/perfundo | partly | "Shkruaj çmimin" only for admins; saves before it opens the client page, warns about a worktop without a material; names what is missing for the cut list, with a link (prompt 10.5); the three workshop rows come from the saved data, calculated by itself (prompt 11.2) |
| Editori | /projects/[id]/rooms/[roomId]/furniture | partly | "Hap ofertën" instead of the running total; the KUJDES card for gaps ("Shto mbushës" / "Shto kuti") stands under the Banaku row; generic cabinets listed under Punëtoria as "Të tjera" |
| Dizajni3D | /projects/[id]/rooms/[roomId]/furniture | partly | No floor swatches or "Ruaj si variant"; "Ruaj foto" needs the prompt 3 migration; portal does not show renders yet |
| Materialet | /projects/[id]/rooms/[roomId]/furniture | partly | "Anësoret e dukshme" sets the side board of every cabinet, not only exposed ones; drawer/upper groups pick all fronts of those cabinets |
| Hekurishtet | /projects/[id]/rooms/[roomId]/furniture | partly | Option cards without pictures; 3D shows bar/knob handles only (no gola or edge profile); no prices in the panel |
| Cmimet | /admin/pricing | n/a | No longer in the design; route and code are kept |
| Oferta | /quotations/[id] | partly | Editor split into smaller components; "Hap ofertën" from a project creates the draft at once, also with incomplete data, and the editor says which rows are empty (prompt 11.2). No automatic prices anywhere (decision 2027-01-02): the admin types the total; where an artboard shows a computed price or difference, it is not built Five grouped rows, send card and "Më shumë" (prompt 11.3). |
| Porosia | /production/[id] | partly | ticks follow the stage; the way back is to the project (prompt 11.1) |
| Ndryshimi | /projects/[id]/ndryshimi | partly | Needs the prompt 4 migration; no 3D side-by-side compare (opens the editor); no new installation date |
| KontrolliPara | /projects/[id]/kontrolli | partly | Six checks (design five + materials); needs the prompt 4 migration; portal shows requests as notifications only |
| Punetoria | /production | partly | Board is the default view, the old list with filters is `?view=list` |
| SiTaBesh | /production/[id]/pjeset | partly | Fillers are their own components (M1, M2, …) with filler, batten and 4 screws; end panels and dishwasher fronts are components P1, P2, … with one assembly step; the L-shaped corner has its own six steps and the note "Prite këndin" on its bottom and shelf; floating shelves have one assembly step and hidden brackets; other screws and connectors are listed only when a hardware rule counts them; labels at /production/[id]/etiketat |
| Prerja | /production/[id]/prerja | partly | Materials without a sheet size in the catalog use the standard 2800 × 2070 sheet; print at /production/[id]/plani |
| Montimi | /production/[id]/montimi | done | Ticks are kept per browser (not shared); texts of steps 1, 2, 4, 5, 6 are ours (the design has only step 3) |
| MatjaTelefon | — | missing | No phone on-site measuring flow |
| Dorezimi | /production/[id] | missing | Installation form exists; no phone layout |
| Portali | /portal | partly | Outside the staff shell; the kitchen is drawn from the front from the published boxes (no hood or dishwasher: appliances are not part of a version); "Dil" is extra; several projects stand under each other; compared with the design at 390 px with sample data, not with a real client account |
| PortaliStafi | /projects/[id]/client | partly | Send card (admins) with the link without an account, numbered requests, "Si e sheh klienti" shows the front of the published version, Ecuria closed (prompt 11.3); needs the project_links migration and Supabase anonymous sign-ins |
| KlientiBallina | /portal/projects/[id]/detajet | partly | "Fotot" are the five stops of the film, so the card is missing without one; "Hap ofertën", sent requests and appointments are extra; compared with the design at 390 px with sample data, not with a real client account |
| KlientiShenim | /portal/projects/[id]/shenim | partly | The pin is drawn on the picture and the stop's name is in the request's title; every note is its own request; looked at in Chrome at 390 px with sample data, not with a real client account |
| KlientiMiratimi | /portal/projects/[id]/mirato | partly | Picture, what is included, total, two checkboxes, signature, "Mirato dhe dërgo": one database function approves the design and accepts its offer (prompt 11.4); an extra "Hap ofertën" link; needs the approve_once migration; not opened in a browser |
| KlientiPorosia | /portal/projects/[id]/porosia | partly | Progress from the real order, installation date, "Shto në kalendar", "Para montimit", call button (prompt 11.4); no sheet count ("2 nga 3 pllaka"); not opened in a browser |
| KlientiVersionet | /portal/quotations/[id] | missing | No A/B side-by-side with prices |
| Prezantimi | — | missing | The client's 3D viewer is removed; its own staff route comes with client side PR 3 |
| EcBrenda | /projects/[id]/rooms/[roomId]/furniture | partly | Staff only: walkthrough in the editor's 3D; first-person room view not verified |
| KlientiFilmi | /portal/projects/[id]/ec-brenda; button in the room's furniture editor | done | The film is made when staff publish a version (the page has to stay open) or with the button; without a film the client sees the kitchen drawn from the front; "Dua ndryshim këtu" is not in the artboard, only in its note; not checked with a real kitchen or on a real phone |
| Perdoruesit | /admin (tab Përdoruesit) | partly | Read-only list; adding, inviting and roles come with feat/staff-users |
| FtesaPunetorit | — | missing | Comes with feat/staff-users |
| Harta | — | n/a | Flow map, docs only |
