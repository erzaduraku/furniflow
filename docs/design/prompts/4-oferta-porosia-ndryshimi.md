# Prompt 4 · Quotation, production order, change after approval, pre-production check

Read `docs/design/prompts/00-rules.md` first.
Design files: Oferta, Porosia, Ndryshimi, KontrolliPara.

> **Decision (2026-12-25): no automatic pricing for now.** The admin types the price of each quotation
> by hand (`workshop_settings.auto_pricing = false`). Pricing code stays behind that switch. Where the
> design files show estimates, price differences or prices per part, leave them out.

## Screens
1. **Oferta (D)** – PR #2 already redesigned it: align the remaining details to the design
   (header "Oferta Q26-0012 · versioni 2", groups from the design, totals block, actions,
   history). Use labels.ts; glossary words; tokens only. Split `quotation-editor.tsx` (630 lines)
   into smaller components without behaviour change.
2. **Porosia (J)** – production order "Porosia PO26-0007 · Kuzhina …", source line
   "Nga dizajni i miratuar · v2", components list, materials, hardware, dates, assigned people,
   block "Për punëtorët" with buttons to Si ta bësh 1 / 2 / 3 (SiTaBesh, Prerja, Montimi –
   prompt 5; link to placeholders until then), print.
3. **Ndryshimi (N2)** – change after approval "v2 → v3": "Çfarë ndryshoi" diff list (cabinet
   added/removed/resized, material, hardware, Banaku), no price per change; the admin is asked for
   the new total (a new quotation version), reason/note from the client request (from portal pin, prompt 7), actions "Dërgoja klientit"
   (new approval needed) and "Ktheje te versioni 2". While a change is pending, the production
   order shows a warning and cannot start.
4. **KontrolliPara (N3)** – checklist before production: measurements confirmed on site, utilities
   (water, power, gas, ventilation) match, client approval of the current version, materials and
   hardware available, deposit paid. Each item: done / missing, who and when, "Kërko nga klienti"
   (sends a portal request) or "Shëno si të kryer". Section "Pagesat": avans / pjesa e dytë /
   mbetja, amount, due date, paid date, method; remaining balance. Production can start only
   when all required items are done (admin can override with a reason).

## Logic (pure, tested)
- `diffDesignVersions(a, b)` → typed list of changes (uses snapshots; price deltas only when
  automatic pricing is on).
- `canStartProduction(checks, payments, approval)` → { ok, missing[] }.
- Payment totals with decimal money, computed from the typed total of the quotation. Payments are
  admin-only; other staff only see whether the deposit is paid.

## Data (show SQL first)
- Reuse existing versions/snapshots/approvals tables. Add only what is missing, likely
  `project_payments` and `preproduction_checks` (or one jsonb checklist column on the order).
- RLS with `private.can_view_project` / `can_edit_project`; SQL tests.
- Portal may read the client-visible part of payments and requests, never internal notes.

## Done when
Approved v2 → edit → Ndryshimi shows the exact diff, the admin types the new total, sends v3 for approval, production
blocked until v3 approved and the checklist is complete; screens match the design; tests; checks +
build green; commit; report.
