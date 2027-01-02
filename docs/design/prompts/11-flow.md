# Prompt 11 · One flow, from the measurement to the handover

Save this file as `docs/design/prompts/11-flow.md`. It has 8 parts. Each part is one session, one branch and one PR.
Do only the part I name, then stop.

Read `docs/design/prompts/00-rules.md` first. The code was read on `main` at b50022c (PR #41); the app was not opened. Confirm each point in
the code before you change it. If one is already fixed, say so and skip it.

**This replaces Part 7 of `10-ui-parity.md`.** The other parts of prompt 10 stay. Part 5 of prompt 10 (a clean cut list) must be merged
before Part 2 here: until then a ready-made kitchen has blocking errors and cannot reach the offer or the workshop.

**Not in this prompt:** Showroom. Do not build it, and do not add it to the menu, although the design's menu shows it. It comes in a later phase.

## The flow we want

Design: `Harta.dc.html`. At every moment there is one clear next step, and it opens in one click.

| # | Who | Step | Screen in the design | Leads to |
|---|---|---|---|---|
| 1 | Staff | New project: customer, address, measurement | ProjektIRi | Dhoma |
| 2 | Staff | Dhoma → Dyer → Kuzhina → Rregullo → Përfundo | Main, Dyer, Kuzhina, Rregullo, Perfundo | 3D, the offer or sending |
| 3 | Staff | Look at it in 3D and present it | Dizajni3D, Prezantimi | back to Përfundo, or sending |
| 4 | Admin | Offer: filled from the design, the admin types one total | Oferta | sending |
| 5 | Staff | Send one link by WhatsApp, Viber, SMS or copy | Oferta, PortaliStafi | waiting for the client |
| 6 | Client | Opens the link without an account, walks in, asks for a change or approves design and price together | KlientiFilmi, KlientiBallina, KlientiShenim, KlientiMiratimi | step 7, or back to step 2 |
| 7 | Staff | Checks before production, then "Dërgo në punëtori" | KontrolliPara, Projekti | the order |
| 8 | Workshop | Parts, cutting, assembly | Punetoria, Porosia, SiTaBesh, Prerja, Montimi | installation |
| 9 | Client | Follows the order | KlientiPorosia | – |
| 10 | Installer | Handover with photos and signature | Dorezimi | project finished |

## Where it breaks today

| Break | Where in the code | Part |
|---|---|---|
| The client asks for a change, but the project says "Prit miratimin". The sent offer wins over the newer answer | `deriveJourney` in `features/projects/journey.ts` | 1 |
| An old approval keeps the project at "Prodhimi" while a newer version waits for the client | same: `reviewStatuses.includes("approved")` looks at all versions, not the newest | 1 |
| Ballina: "Hap dizajnin" opens the client page, "Krijo porosinë" opens a separate form | `features/dashboard/todo.ts` | 1 |
| "Vazhdo: 3D dhe materialet →" in Rregullo opens Përfundo | `features/kitchen/labels.ts:202`, `adjust-step.tsx:137` | 1 |
| Workshop data is made only by a button on `/projects/[id]/manufacturing`. Without it the offer is empty and the order is refused, although Përfundo says "gati" | `generateManufacturingSnapshot` is called only from `regenerate-panel.tsx`; `getSnapshotFreshness` blocks the rest | 2 |
| Sending takes three pages: create and send the offer, publish the design, create an invitation and copy it | `create-quotation-form.tsx`, `/projects/[id]/client`, `sharing-panel.tsx` | 3 |
| A client with only a phone number cannot be invited, although a new project asks only for name and phone | `invitationSchema` in `features/portal/schemas.ts` requires an email | 3 |
| The client needs an account and a login to see the kitchen | `app/invite/[token]/page.tsx` | 3 |
| "Mirato" approves only the design. The offer stays "E dërguar" until the client accepts it on another page | `decide_design_review` does not touch the quotation; `respond_to_quotation` is separate | 4 |
| Two ways to create an order: the form on the project page and `/production/new`, which Ballina and Kontrolli use | `next-step-card.tsx`, `send-to-workshop.tsx`, `todo.ts` | 5 |
| A change after the order exists does not stop the order | no link between `production_orders` and a newer design version | 6 |

---

## Part 1 · The next step is always right (`fix/flow-next-step`)

No database change.

- `deriveJourney` uses only the newest design version that is not `superseded`. Pass it in the input instead of the list of all statuses; both
  `overview-queries.ts` and `hub-queries.ts` must send it.
  - newest = changes requested or rejected → **Dizajni**, also when an offer was sent
  - newest = awaiting approval → **Miratimi**, also when an older version was approved
  - newest = approved → **Prodhimi**
  - an order that has started, or an installation, keeps its own step. If a newer version waits at the same time, say so in the next-step card.
- A new state in "Hapi tjetër" when the client asked for a change: title "Klienti kërkoi ndryshim", the client's words and place, primary
  "Hap dizajnin →", secondary "Përgjigju".
- Dizajni and Oferta: the next-step card offers what is really missing. Kitchen empty → Kuzhina. Kitchen ready, no offer → "Krijo ofertën".
  Offer without a total → "Shkruaj çmimin". Total typed → "Dërgoja klientit".
- Ballina: each row opens the place where the work is done, as in the design. Approved → the project page, where "Dërgo në punëtori" is. Request →
  the project page with the request in the next-step card. Offer → the offer. Changed after approval → Ndryshimi.
- Rregullo: the button says "Vazhdo: përfundo →". 3D stays one click away in Rregullo and in Përfundo, and the editor's button leads back to Përfundo.
- Every screen of the flow has one way back, to the project.

Tests: one case for each row of states above in `tests/project-journey.test.ts`, including "change requested after the offer was sent".

**Done when** Ballina, the project list, the client's page and the project page show the same step for the same project in all these states.

## Part 2 · Workshop data by itself (`feat/auto-workshop-data`)

Needs Part 5 of prompt 10.

- One server function `ensureManufacturing(projectId)`: if the newest data matches the current design, return it. Otherwise calculate and store it once. Never
  store the same result twice: the free plan has little space. Use the settings of the last calculation, else the defaults.
- Call it when Përfundo opens (after saving), before an offer is created or refreshed, and before an order is created. Two calls at the same
  time must not store two copies.
- Përfundo shows the state of the **saved** data. Three rows: "gati", or exactly what is missing with a link to fix it.
- "Hap ofertën" opens the project's offer. If none exists, create the draft at once and open it: no form, no checkbox. The form at `/quotations/new` stays
  only for starting without a project.
- If the data is blocked, still create the draft, leave those rows empty and say why. Never invent a quantity. Only the order stays blocked.
- Keep "Krijo përsëri" on the manufacturing page for saw settings and for errors.

**Done when** I go from Përfundo to an offer with filled rows, and later to an order, without ever opening the manufacturing page.

## Part 3 · Send once, one link (`feat/send-to-client`)

Design: Oferta, PortaliStafi, Perfundo.

**First show me a short plan for the link and wait for my OK.** It must cover:

- The link opens without an account, lasts 7 days, works for one project only and can be revoked. Store only the hash of the token.
- WhatsApp and Viber open links by themselves to show a preview. Opening the page must therefore not use up the link: the client taps "Hap kuzhinën"
  first, and the preview shows no name, price or picture.
- After that tap the phone stays signed in to this project. "Dërgo prapë" makes a new link for another phone.
- Compare at least two ways, for example an anonymous Supabase user that receives the project share, and a server-side session. Say what each means for RLS,
  for the free plan, and for clients who already have an account. Login with email keeps working.
- Staff accounts must never lose their session when they open a client link to test it.

**Then build one action "Dërgoja klientit"** that does everything in order: save, make sure the workshop data is current, mark the offer as sent and share it, publish the
design version with that offer, create the link. If one step fails, stop, say which one, and make it safe to press again: no second version, no second offer.

- One shared card on Oferta and PortaliStafi, opened from Përfundo too: client's name and phone, WhatsApp, Viber, SMS, "Kopjo linkun", the message ready to send.
  It opens my own app. FurniFlow sends nothing by itself.
- No phone number: ask for it in the card and save it to the customer.
- Offer without a total: the admin types it here. Staff who are not admins see "Çmimin e shkruan admini" and can send only the design, clearly named so.
- After sending, the project shows "Dërguar me WhatsApp · date". It records that the app was opened, not that the message was delivered.
- Oferta: five grouped rows (Kabinetet, Banaku, Kantimi dhe pajisjet, Puna dhe montimi, Transporti) with "nga dizajni" or "manual"; the total and its note
  at the top of the right card; discount, conditions, notes, Versionet and Historia under "Më shumë", closed.
- PortaliStafi: numbered requests with "Bëje ndryshim" and "Përgjigju"; "Si e sheh klienti" on each version; Ecuria closed at the bottom.

SQL tests: another project, another firm, an expired link, a revoked link and a used link show nothing.

**Done when** I send a kitchen with a price from Përfundo in under a minute, and it opens on a phone that has never used FurniFlow.

## Part 4 · The client approves once (`feat/client-approve-once`)

Design: KlientiFilmi, KlientiBallina, KlientiShenim, KlientiMiratimi, KlientiPorosia.

- The link opens the walk, then Kuzhina juaj, where "Kërko ndryshim" and "Mirato" are.
- **Mirato:** picture, what is included, total, the two checkboxes, signature with "Pastro", "Mirato dhe dërgo". One database function approves the
  design version **and** accepts the offer attached to it, or does neither. It stores name, time, version, offer and signature.
- It refuses an expired offer, a newer version, or an offer that changed, and explains that in plain Albanian.
- A version without an offer can be approved, but the page says that the price comes later. The project then asks the admin for the offer, not for the order.
- When staff record the approval for the client, the same function runs and the record says who did it.
- **Kërko ndryshim:** touch the picture, several notes, sent together. The project moves to Dizajni (Part 1).
- **Ndjek porosinë:** opens after approval. Progress from the real order, installation date, "Shto në kalendar", "Para montimit", call the workshop. Each notice to the client
  is in Albanian: check `production_event_notify`, which writes English titles.

**Done when** one tap on "Mirato dhe dërgo" makes the design approved, the offer "E pranuar" and the project ready for the checks.

## Part 5 · One way to the workshop (`fix/one-way-to-workshop`)

Design: Projekti, KontrolliPara, Porosia, Punetoria.

- After approval the next-step card shows the checks as "3 nga 6 gati" with the open ones named and a link to Kontrolli. When all are done, it shows the
  form with the responsible person and the installation date.
- Kontrolli ends with the same form. Both use `sendToWorkshop`. Keep the admin's override with a written reason.
- `/production/new` without a project stays as a list to choose from. With a project it opens the project page. No second form.
- "Shëno si të kryer" and the deposit are done in Kontrolli, without leaving the page.
- After "Dërgo në punëtori" the order opens. From there "Si ta bëj", Prerja and Montimi are one click away, and each leads back to the order.
- The project page follows the order by itself: today the project status does not change when an order is created. Show me how you want to keep them in step
  before you write SQL.

**Done when** an approved kitchen reaches the workshop from the project page or from Kontrolli, with the same result and no other page.

## Part 6 · Changes after approval (`feat/change-after-approval`)

Design: Ndryshimi.

- Show me first how an order can be paused. Proposal: a paused state on the order with a reason, not a new production stage. Wait for my OK.
- When the design changes after approval, the order is paused, the workshop sees "Ndalur: pret miratimin e versionit 3" and nobody can move it on.
- Work that is already done is not undone. List it, so I can decide.
- Ndryshimi: what was and what will be, the new total typed there, and the send card from Part 3. One action makes the new offer version and the new design version.
- Signed → new workshop data, the order follows the new version and continues by itself. "Ktheje te versioni i miratuar" → the order continues unchanged.
- Publishing a new version is refused today when the project status is "in_production". Allow it only while the order is paused and not yet installed.

**Done when** I change a handle on a kitchen that is being cut, the order stops, the client signs on the phone and the order continues with the new list.

## Part 7 · 3D and presentation in the flow (`feat/flow-present`)

Design: Dizajni3D, Prezantimi, EcBrenda. If Part 6 of prompt 10 already built some of this, use it and add only the links.

- From 3D: "Prezanto klientit" opens the full-screen presentation without tools or prices.
- Presentation: Ec brenda, Ruaj foto, "Dërgoja klientit për miratim" (the card from Part 3), "Mbyll prezantimin" back to the same view.
- Versions A and B only if a project can really hold two designs. Check first. If not, show me a plan and leave the switch out.

**Done when** I show a kitchen to a client on a large screen and send it without going back to the office pages.

## Part 8 · The two ends: measuring and handover (`feat/flow-phone-ends`)

Design: MatjaTelefon, Dorezimi. Follow `6-telefoni-matja-dorezimi.md` for the details.

- A measurement in the calendar opens the phone page of that project. "Dërgo në zyrë" fills Dhoma and Dyer and ticks the check "Rimatja në vend" only when it is a
  second measurement.
- The handover opens from today's installation. "Përfundo dorëzimin" finishes the order and the project. A damaged part stays open as a task.

**Done when** a project goes from the first measurement to "Projekti përfundoi" without anybody setting a status by hand.

---

## At the end of every part

1. Walk the whole flow on a test project, from a new project up to the part you changed. List each click, and say where you had to leave the flow.
   If you cannot open the app, say so clearly. Reading the code is not enough to call a part done.
2. Try the wrong order too: an empty kitchen, an offer without a total, an expired link, no phone number, pressing twice.
3. Update `INDEX.md` and `PARITY.md`. Run `check:quiet`, `build` and `furniflow-reviewer`; for SQL also `furniflow-db-reviewer`, and wait for my OK before `db push`.
4. Report in at most 15 lines. Then ask me exactly: "Push and open PR?"
