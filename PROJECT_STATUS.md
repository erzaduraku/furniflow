# FurniFlow: Project Status

Last updated: 2026-12-15

## Phase 1: Project foundation ✅

- [x] Next.js 16.5 App Router, React 19.3 and TypeScript (`strict`)
- [x] Tailwind CSS 4 with shadcn/ui (base-nova, neutral) and Lucide icons
- [x] Supabase cloud project `afhvbsasmzqgzysrbqvw` connected (no Docker; switched from local because of disk space)
- [x] `@supabase/ssr` browser, server and proxy clients with env validation (`lib/supabase/`)
- [x] `proxy.ts` refreshing the Supabase session cookie (no route protection yet)
- [x] Generated database types (`types/database.ts`; the schema is empty for now)
- [x] App shell: collapsible sidebar, top navigation, empty dashboard (no placeholder data)
- [x] Module folders: `features/`, `engines/`, `stores/`, `types/`, `tests/`, `supabase/migrations/`
- [x] npm scripts for dev, lint, typecheck, test and Supabase
- [x] Vitest with unit tests for env parsing and navigation matching
- [x] `.env.local.example` and README with Windows PowerShell setup

## Next phases (not started)

- [ ] Authentication (Supabase Auth, sign-in, route protection in `proxy.ts`)
- [ ] Database schema and RLS policies (migrations)
- [ ] Customer management
- [ ] Project management
- [ ] 2D planning
- [ ] 3D visualization
- [ ] Real dashboard metrics from live data

## Notes

- Migrations are written to `supabase/migrations/` and applied to the cloud project.
- Add sidebar entries in `components/layout/navigation.ts` only when their route exists.
- After schema changes, run `npm run db:types`.
