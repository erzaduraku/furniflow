# Prompt 7 · Client portal (phone) and presentation

Read `docs/design/prompts/00-rules.md` first.
Design files: Portali, KlientiBallina, KlientiVendi, Klienti360, KlientiShenim, KlientiMiratimi,
KlientiPorosia, KlientiVersionet, Prezantimi, EcBrenda.
The client NEVER sees the editor, prices of single parts or internal notes. Only pictures, views,
the offer total and simple actions. Access through the existing portal token link.

> **Decision (2026-12-25): no automatic pricing for now.** The admin types the price of each quotation
> by hand (`workshop_settings.auto_pricing = false`). Pricing code stays behind that switch. Where the
> design files show estimates, price differences or prices per part, leave them out.
> The client sees only the typed total (and the list of what is included, without amounts).

## Client screens (phone, 390 px)
1. **Portali (F) / KlientiBallina (P1 · Kuzhina juaj)** – hero picture, short description
   ("Kuzhinë në formë L · frontet e bardha mat pa doreza · Banaku Evora Marvel …"), "Ku jemi"
   (current stage), "Oferta" (total, open offer), buttons to the views and to approval.
2. **KlientiVendi (P2 · Ku doni të qëndroni?)** – top plan of the kitchen with 3 numbered
   "seats" (Te dera, Te tavolina, Te qoshja) like a stadium seat map; tap → P3 on that view.
3. **Klienti360 (P3)** – full-screen view with switch "1 · Te dera / 2 · Te tavolina /
   3 · Te qoshja"; drag to look around when a panorama exists (equirectangular webp on a sphere
   with three.js, gyro optional), otherwise a still picture. Pictures are made by staff in
   Prezantimi and stored in Storage (signed URLs, webp, 0.3–1.5 MB).
4. **KlientiShenim (P4)** – tap on the picture to drop a pin → "Shënimi N · Çfarë të ndryshojmë?"
   with categories Ngjyra / Dorezat / Masa / Tjetër + text. Creates a change request visible on
   the project timeline and in Ndryshimi (prompt 4).
5. **KlientiVersionet (P7)** – choose version A or B: picture, 3 key differences, and the total the
   admin typed for each version.
6. **KlientiMiratimi (P5 · Mirato kuzhinën)** – "Çfarë përfshihet" list, total, terms, full name,
   signature pad with "Pastro", approve. Store approval with version id + snapshot hash, time,
   name, signature path. After approval the design is locked (changes → Ndryshimi).
7. **KlientiPorosia (P6 · Kuzhina juaj po bëhet)** – timeline of the order stages (from
   Punëtoria), installation date, "Para montimit" checklist for the client (empty the room, water
   and power ready …), payments due (client-visible part only, computed from the typed total), handover photos when done.

## Staff screens
8. **Prezantimi (7)** – presentation mode on desktop/tablet: toggle "A · E bardhë /
   B · Gjelbër + dru", camera seats 1–3, "Ruaj foto" saves the 3 views (and optional 360
   panorama) for the portal. Renders run in the staff browser (R3F); never on Vercel.
9. **EcBrenda (8 · Ec brenda)** – first-person walk inside the 3D room (WASD / touch joystick,
   eye height 1.6 m, collisions with walls), for showing the client in the showroom.

## Security (show SQL first)
- Portal read/write only through SECURITY DEFINER functions with `search_path = ''`, token check,
  project scope, minimal columns; or RLS on a portal role. Never return internal notes.
- Change requests and approvals: insert-only for the client; staff can resolve.
- Signed URLs with short expiry for pictures; no public bucket.
- SQL tests for every portal function (valid token, wrong token, other project).

## Done when
A client on a phone opens the link, sees the kitchen from 3 seats, drops a pin to ask for a
change, picks A or B, signs the approval and later follows the order; staff saves the views from
Prezantimi; screens match the design; SQL tests; checks + build green; commit; report.
