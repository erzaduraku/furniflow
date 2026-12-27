# FurniFlow design – index

Source of truth: `docs/design/artifact/*.dc.html` (copied from the design canvas
https://claude.ai/artifact/JCjSKXDrMutJZyQnNwTbpF on 2026-12-27, version 1798327384-127b).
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
| 2 | Gatshme | 3a · Kuzhinat e gatshme (provuar në këtë dhomë) |
| 2 | Pershtate | 3b · Përshtatja në dhomë + ndrysho shpejt |
| 2 | Rregullo | 4 · Rregullo + Këshilltari |
| 2 | Perfundo | 5 · Përfundo |
| 3 | Editori | Editori i mobilieve – i thjeshtuar |
| 3 | Dizajni3D | 6 · 3D dhe materialet |
| 3 | Materialet | 6b · Zgjedhja e materialeve (Ctrl + klik) |
| 3 | Hekurishtet | 6c · Hekurishtet: doreza, shina, mentesha, këmbë |
| 3 | Cmimet | K2 · Lista e çmimeve të furnitorit |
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
| 7 | KlientiBallina | P1 · Kuzhina juaj |
| 7 | KlientiShenim | P4 · Kërko ndryshim me një prekje |
| 7 | KlientiMiratimi | P5 · Mirato |
| 7 | KlientiPorosia | P6 · Ndjek porosinë |
| 7 | KlientiVersionet | P7 · Zgjidhni versionin A ose B (me çmim) |
| 7 | Prezantimi | 7 · Prezantimi për klientin |
| 7 | EcBrenda | 8 · Ec brenda |
| 7 | KlientiFilmi | P8 · Hyrja e klientit: ecje në kuzhinë (linku hapet këtu) |
| staff-users | Perdoruesit | K3 · Përdoruesit: admini shton punëtor |
| staff-users | FtesaPunetorit | K4 · Punëtori hap ftesën (telefon) |
| all | Harta | Flow map: staff, client, workshop |

## Status (fill in during prompt 1, keep updated after every prompt)

| File | Route | Status (done / partly / missing) | Gap |
|---|---|---|---|
| Hyrja | /login | done | Compared in the browser at 1440 px |
| Ballina | / | done | Extra card "Presin miratimin e klientit"; signed-in view not checked in the browser |
| Projektet | /projects | done | "Të përfunduara këtë muaj" uses updated_at (no completion date stored); signed-in view not checked in the browser |
| Klientet | /customers, /customers/[id] | done | Aligned to a render of the design; signed-in view not checked in the browser |
| Kalendari | /calendar | done | Aligned to a render of the design; signed-in view not checked in the browser |
| Cilesimet | /admin | partly | Default materials read-only; signed-in view not checked in the browser; Excel import and "+ Shto material" missing |
| ProjektIRi | /projects/new | done | Kitchen opens the wizard, other types the hub; not checked in the browser |
| Projekti | /projects/[id] | partly | No project photos in the app, so no photo documents; not checked in the browser |
| Main | /projects/[id]/kitchen/[roomId]/dhoma | partly | No prefill from phone measurement (prompt 6); not checked in the browser |
| Dyer | /projects/[id]/kitchen/[roomId]/dyer | done | Not checked in the browser |
| Kuzhina | /projects/[id]/kitchen/[roomId]/kuzhina | done | Not checked in the browser |
| Gatshme | /projects/[id]/kitchen/[roomId]/gatshme | done | Templates are data in lib/templates (not in the database); not checked in the browser |
| Pershtate | /projects/[id]/kitchen/[roomId]/pershtate | partly | 3D is a toggle, not beside the plan; added fillers are in the list of changes; not checked in the browser |
| Rregullo | /projects/[id]/kitchen/[roomId]/rregullo | done | Fillers are real parts: selected in the plan or on the wall; gaps offer "Shto mbushës" / "Shto kuti"; not checked in the browser |
| Perfundo | /projects/[id]/kitchen/[roomId]/perfundo | done | "Shkruaj çmimin" only for admins; not checked in the browser |
| Editori | /projects/[id]/rooms/[roomId]/furniture | partly | "Hap ofertën" instead of the running total; the KUJDES card for gaps ("Shto mbushës" / "Shto kuti") stands under the Banaku row; generic cabinets listed under Punëtoria as "Të tjera"; not checked in the browser |
| Dizajni3D | /projects/[id]/rooms/[roomId]/furniture | partly | No floor swatches or "Ruaj si variant"; "Ruaj foto" needs the prompt 3 migration; portal does not show renders yet; not checked in the browser |
| Materialet | /projects/[id]/rooms/[roomId]/furniture | partly | "Anësoret e dukshme" sets the side board of every cabinet, not only exposed ones; drawer/upper groups pick all fronts of those cabinets; not checked in the browser |
| Hekurishtet | /projects/[id]/rooms/[roomId]/furniture | partly | Option cards without pictures; 3D shows bar/knob handles only (no gola or edge profile); no prices in the panel; not checked in the browser |
| Cmimet | /admin/pricing | done | Upload, column mapping and diff have no artboard; needs the prompt 3 migration; not checked in the browser |
| Oferta | /quotations/[id] | done | Editor split into smaller components; signed-in view not checked in the browser |
| Porosia | /production/[id] | done | ticks follow the stage; not checked in the browser |
| Ndryshimi | /projects/[id]/ndryshimi | partly | Needs the prompt 4 migration; no 3D side-by-side compare (opens the editor); no new installation date; not checked in the browser |
| KontrolliPara | /projects/[id]/kontrolli | done | Six checks (design five + materials); needs the prompt 4 migration; portal shows requests as notifications only; not checked in the browser |
| Punetoria | /production | done | Board is the default view, the old list with filters is `?view=list`; not checked in the browser |
| SiTaBesh | /production/[id]/pjeset | partly | Fillers are their own components (M1, M2, …) with filler, batten and 4 screws; other screws and connectors are listed only when a hardware rule counts them; labels at /production/[id]/etiketat; not checked in the browser |
| Prerja | /production/[id]/prerja | done | Materials without a sheet size in the catalog use the standard 2800 × 2070 sheet; print at /production/[id]/plani; not checked in the browser |
| Montimi | /production/[id]/montimi | done | Ticks are kept per browser (not shared); texts of steps 1, 2, 4, 5, 6 are ours (the design has only step 3); not checked in the browser |
| MatjaTelefon | — | missing | No phone on-site measuring flow |
| Dorezimi | /production/[id] | partly | Installation form exists; no phone layout |
| Portali | /portal | done | Outside the staff shell; the kitchen is drawn from the front from the published boxes (no hood or dishwasher: appliances are not part of a version); "Dil" is extra; several projects stand under each other; compared with the design at 390 px with sample data, not with a real client account |
| KlientiBallina | /portal/projects/[id]/detajet | done | "Fotot" are the five stops of the film, so the card is missing without one; "Hap ofertën", sent requests and appointments are extra; compared with the design at 390 px with sample data, not with a real client account |
| KlientiShenim | /portal/projects/[id]/shenim | done | The pin is drawn on the picture and the stop's name is in the request's title; every note is its own request; looked at in Chrome at 390 px with sample data, not with a real client account |
| KlientiMiratimi | /portal/projects/[id]/mirato, /portal/quotations/[id] | partly | The earlier decision form on its own page; no signature yet (client side PR 3); looked at in Chrome at 390 px with sample data, not with a real client account |
| KlientiPorosia | /portal/projects/[id]/detajet | partly | "Ku jemi" steps only; no own screen, the English list of events is gone |
| KlientiVersionet | /portal/quotations/[id] | partly | No A/B side-by-side with prices |
| Prezantimi | — | missing | The client's 3D viewer is removed; its own staff route comes with client side PR 3 |
| EcBrenda | /projects/[id]/rooms/[roomId]/furniture | partly | Staff only: walkthrough in the editor's 3D; first-person room view not verified |
| KlientiFilmi | /portal/projects/[id]/ec-brenda; button in the room's furniture editor | done | The film is made when staff publish a version (the page has to stay open) or with the button; without a film the client sees the kitchen drawn from the front; "Dua ndryshim këtu" is not in the artboard, only in its note; not checked with a real kitchen or on a real phone |
| Perdoruesit | /admin (tab Përdoruesit) | partly | Read-only list; adding, inviting and roles come with feat/staff-users |
| FtesaPunetorit | — | missing | Comes with feat/staff-users |
| Harta | — | n/a | Flow map, docs only |
