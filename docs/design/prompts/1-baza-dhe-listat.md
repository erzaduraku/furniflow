# Prompt 1 · Design base, app shell and main lists

Read `docs/design/prompts/00-rules.md` first. Then `docs/design/INDEX.md`.
Design files for this prompt: Hyrja, Ballina, Projektet, Klientet, Kalendari, Cilesimet
(+ the `<style>` block of any one file for the shared classes).

## Step 0 · Status audit (no code)
For EVERY row in `docs/design/INDEX.md` find the matching route/component in the app (use
`furniflow-explorer`). Fill the Status table: route, done / partly / missing, one-line gap.
Commit `docs/design/` (the whole folder). Show me the table, then continue with step 1.

## Step 1 · Design tokens
Move the design's shared styles into the theme (`app/globals.css` with Tailwind v4 `@theme`, or the
existing token file). Names are suggestions; keep any existing names that already mean the same.
- Colours: `--ff-bg #F4F3EF`, `--ff-surface #FFFFFF`, `--ff-surface-2 #EDECE7`, `--ff-line #E2E0DA`,
  `--ff-line-strong #D6D3CC`, `--ff-ink #1C1B19`, `--ff-ink-2 #4A4843`, `--ff-muted #5F5C56`,
  `--ff-muted-2 #8A8780`, `--ff-primary #0F5F59`, `--ff-primary-hover #0A4440`,
  `--ff-primary-soft #E3F0EE`, `--ff-wood #6E4A31`, `--ff-warn #D97706`, `--ff-warn-soft #FEF3C7`,
  `--ff-warn-ink #92400E`, `--ff-ok #166534`.
- Radius: 10 (inputs, nav), 12 (buttons, tiles), 14 (cards), 999 (chips). Font: Inter 400/500/600/700.
- Components (reuse/extend existing ui components): Card, Button (primary 46 px), Button secondary,
  Chip, Hint text, Label, Input (46 px), Tile (selectable, `on` state with 2 px primary border),
  NavItem (44 px, active = primary-soft background).
- Replace hard-coded hex colours in `app/` and `components/` with tokens (also `#eeede8` in the
  quotation editor from PR #2).
- Add the glossary to one file (e.g. `lib/i18n/terms.ts`) and fix wrong words across the app:
  "fiok" → "sirtar", "Pllaka e punës" → "Banaku", hardware = "Hekurishtet", status `draft` →
  Albanian label as in the design.

## Step 2 · App shell
Sidebar + header exactly as in Ballina/Projektet: logo, nav items in the design order, active state,
user menu. Collapses to icons below 1280 px. Phone routes (prompts 6 and 7) do NOT use this shell.

## Step 3 · Screens
1. **Hyrja (L)** – login: headline "Nga matja te montimi, në një vend.", email + password, "Hyr".
   Use the existing Supabase auth. Albanian error messages.
2. **Ballina (A)** – greeting by time of day ("Mirëmëngjes" …), cards: "Duhet bërë sot" (tasks
   from appointments, quotations waiting, orders due), "Projektet aktive", "Punëtoria këtë javë"
   (counts per workshop stage), "Kalendari" (today + next days). Every item links to its screen.
3. **Projektet (G)** – tabs Aktive / Presin klientin / Në punëtori / Të përfunduara / Të gjitha,
   search, project cards/rows with client, type, stage chip, next date, value. Map tabs to the
   existing project statuses (no new status column unless missing – then show SQL).
4. **Klientet (H)** – list + detail panel: contact data, "Projektet" of the client,
   "Shënime (vetëm për stafin)" (internal, never shown in the portal).
5. **Kalendari (I)** – already built (commit 8dac97c): align to the design: Java / Muaji / Lista,
   "+ Shto", day columns, today highlighted ("· sot"), appointment colours per type.
6. **Cilesimet (K)** – tabs Punëtoria / Materialet & çmimet / Përdoruesit / Oferta, section
   "Standardi i punëtorisë" (default materials: Trupi, Frontet, Banaku, Bazamenti, edge banding).
   Add card "Hapësira": database size and storage used vs Free limits (500 MB DB, 1 GB files),
   warning at 80 %. DB size needs an admin-only RPC (`pg_database_size`) → show SQL first.

## Done when
Every screen above matches its design file side by side at 1440 px and still works at 1024 px,
no hard-coded hex left in touched files, Status table filled, checks + build green, commit, report.
