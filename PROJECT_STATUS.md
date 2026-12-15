# FurniFlow: Project Status

Last updated: 2026-12-15

## Phase 1: Project foundation ✅

- [x] Next.js 16.5 App Router, React 19.3, TypeScript (`strict`), Tailwind CSS 4, shadcn/ui, Lucide
- [x] Supabase cloud project `afhvbsasmzqgzysrbqvw` (no Docker)
- [x] `@supabase/ssr` browser, server and proxy clients with env validation
- [x] App shell (sidebar, top bar), Vitest, README

## Phase 2: Database and authentication ✅

### Database (applied to the cloud project)
- [x] `20261215223524_initial_schema`: 15 tables, integer-millimeter geometry, soft delete on customers/projects/rooms
- [x] `20261215223552_roles_and_permissions`: roles seed, `private.*` SECURITY DEFINER helpers, integrity triggers
- [x] `20261215223619_rls_policies`: RLS on every table, 38 policies, no `anon` access
- [x] `20261215223633_auth_and_audit_triggers`: profile creation from `auth.users`, audit logging
- [x] Internal costs isolated in `project_financials` (admin-only)
- [x] Generated types in `types/database.ts`
- [x] Supabase security advisor: 0 issues

### Application
- [x] Email/password sign-in and sign-out (Server Actions, Zod validation, no account enumeration)
- [x] `proxy.ts` session refresh and redirect to `/login` for signed-out users (safe `next` redirects)
- [x] Server-side role checks: `requireUser()` and `<RoleGate>` (any role, `/workspace` = admin+employee, `/admin` = admin)
- [x] Login, unauthorized, loading and error states
- [x] Role-aware navigation and user menu
- [x] Zod schemas: profile, customer, project, room, wall, opening, obstacle (type-checked against DB types)

### Open items
- [x] Run `supabase/tests/rls_access_test.sql` against the database (passed, 47 checks)
- [ ] Create the first admin account (see README → "First admin")
- [ ] Disable public sign-ups in Supabase Auth settings (accounts are created by admins)
- [ ] Split `for all` editor policies on walls/openings/obstacles into insert/update/delete (performance advisor warning)
- [ ] End-to-end sign-in test once a real account exists

## Phase 3: Customer management ✅

### Database
- [x] `20261215235900_customer_management` applied (via the SQL editor). Additive only:
  `first_name`/`last_name` (NOT NULL, backfilled from `name`), `name` derived by trigger, `created_by default auth.uid()`,
  length checks, unique active email (case-insensitive), sort indexes, `customer_cities()` RPC (security invoker, RLS applies)
- [x] `types/database.ts` regenerated from the database; security advisor: 0 issues
- Field mapping: notes → `internal_notes`, address → `address_line1` (existing columns reused)

### Application (`features/customers/`, routes under `/customers`)
- [x] List: server-side search (first/last name, email, phone; multi-word), city filter, sort (newest/oldest/name), pagination (20/page), loading/empty/error/out-of-range states
- [x] Create / edit (React Hook Form + Zod, email lowercased, phone normalized, duplicate email → field error)
- [x] Archive (soft delete) with confirmation dialog; blocked while the customer has open projects; projects keep their FK
- [x] Details page: personal/contact info, notes, dates, RLS-visible projects with status and count, empty state
- [x] "New project" entry point → `/projects/new?customer=<id>` (prefilled placeholder until project CRUD exists)
- [x] Access: staff-only routes (`RoleGate`), admin-only mutations checked in Server Actions, RLS unchanged and never bypassed
- [x] Tests: `tests/customers.test.ts` (validation, search params, query building, pagination, sorting, CRUD actions, unauthorized access); RLS SQL test extended with customer checks

### Open items
- [x] `supabase/tests/rls_access_test.sql` passed (47 checks)
- [ ] Record the migration in history: `npx supabase migration repair --status applied 20261215235900` (the SQL editor does not record it; `db push` would retry it)
- [ ] End-to-end browser test once the first admin account exists
- [ ] Archived customers have no restore UI (admins can still read them via RLS)
- [ ] Substring search uses `ilike` without trigram indexes: fine for workshop-sized data, add `pg_trgm` if it grows
- [ ] Run Vitest from an upper-case `D:\` path on Windows: a lower-case `d:` working directory loads Vitest twice and every suite fails with "reading 'config'"

## Next phases (not started)

- [ ] User management UI (invite users, assign roles)
- [ ] Project management
- [ ] Room editor (2D)
- [ ] Furniture engine and 3D visualization

## Notes

- Migrations live in `supabase/migrations/` and are applied to the cloud project (MCP or `npm run db:push`).
- After schema changes, regenerate `types/database.ts`.
- Project version snapshots must never include `project_financials` data: clients can read snapshots.
