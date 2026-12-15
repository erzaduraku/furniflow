# FurniFlow

Furniture project management and design workspace. It is built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 and shadcn/ui, and uses the Supabase cloud project `afhvbsasmzqgzysrbqvw`. Docker is not required.

## Prerequisites

| Tool | Version | Check |
| --- | --- | --- |
| Node.js | 24 LTS | `node -v` |
| npm | 11+ | `npm -v` |

The Supabase CLI is installed as a dev dependency, so it doesn't need a global install. Run it with `npx supabase` or the `npm run db:*` scripts.

## Setup (Windows PowerShell)

```powershell
# 1. Install dependencies
npm install

# 2. Create your env file and paste the publishable key
#    (Supabase Dashboard -> Project Settings -> API Keys)
Copy-Item .env.local.example .env.local

# 3. Start the app
npm run dev
```

Open <http://localhost:3000>.

| Variable | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://afhvbsasmzqgzysrbqvw.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Dashboard → Project Settings → API Keys (`sb_publishable_...`) |

Never put the secret key or the service-role key in a `NEXT_PUBLIC_` variable.

### Database CLI (optional)

The `db:types`, `db:link` and `db:push` scripts talk to the cloud project and need a one-time `npm run db:login`. Migrations live in `supabase/migrations/`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` / `npm start` | Make a production build and serve it locally |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Generate route types and run `tsc --noEmit` |
| `npm test` / `npm run test:watch` | Run Vitest once / in watch mode |
| `npm run check` | Run typecheck, lint and tests |
| `npm run db:login` | Log the Supabase CLI in (one time) |
| `npm run db:link` | Link the CLI to the cloud project |
| `npm run db:migration:new -- <name>` | Create a new migration file in `supabase/migrations/` |
| `npm run db:push` | Apply pending migrations to the cloud project |
| `npm run db:types` | Regenerate `types/database.ts` from the cloud schema |

After changing the schema, run `npm run db:types`.

## Project structure

```
app/                 Routes (App Router). (app)/ holds the authenticated shell.
components/
  layout/            App sidebar, header and navigation config
  ui/                shadcn/ui primitives (generated: add with `npx shadcn add <name>`)
features/            Feature modules (domain UI, actions, queries)
engines/             Framework-independent domain logic (calculations, 2D/3D)
hooks/               Shared React hooks
lib/
  supabase/          Browser, server and proxy Supabase clients and env validation
stores/              Client state stores
types/               Shared types, including the generated database.ts
supabase/            Supabase CLI config and migrations/
tests/               Vitest tests
proxy.ts             Next.js proxy (formerly middleware): refreshes the Supabase session
```

### Supabase clients

- `@/lib/supabase/client`: `createClient()` for Client Components.
- `@/lib/supabase/server`: `await createClient()` for Server Components, Server Functions and Route Handlers. Create one per request.
- `@/lib/supabase/proxy`: `updateSession()`, used by `proxy.ts` to keep auth cookies fresh.

## Troubleshooting

- **`ENOSPC: no space left on device`**: npm writes its cache and logs to the C: drive even when the project is on D:. Free some space on C:.
- **Vitest fails with `Cannot read properties of undefined (reading 'config')`**: the shell's working directory uses a lowercase drive letter (`d:\furniflow`), which is common in Git Bash. Run tests from PowerShell at `D:\furniflow`, or `cd` into the path with an uppercase drive letter.
- **`Missing Supabase environment variables`**: `.env.local` is missing or incomplete. Repeat setup step 2 and restart `npm run dev`.

See [PROJECT_STATUS.md](PROJECT_STATUS.md) for progress and planned work.
