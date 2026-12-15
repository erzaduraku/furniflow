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
- [ ] Run `supabase/tests/rls_access_test.sql` against the database (needs approval: it inserts test users inside a transaction that always rolls back)
- [ ] Create the first admin account (see README → "First admin")
- [ ] Disable public sign-ups in Supabase Auth settings (accounts are created by admins)
- [ ] Split `for all` editor policies on walls/openings/obstacles into insert/update/delete (performance advisor warning)
- [ ] End-to-end sign-in test once a real account exists

## Next phases (not started)

- [ ] User management UI (invite users, assign roles)
- [ ] Customer management
- [ ] Project management
- [ ] Room editor (2D)
- [ ] Furniture engine and 3D visualization

## Notes

- Migrations live in `supabase/migrations/` and are applied to the cloud project (MCP or `npm run db:push`).
- After schema changes, regenerate `types/database.ts`.
- Project version snapshots must never include `project_financials` data: clients can read snapshots.
