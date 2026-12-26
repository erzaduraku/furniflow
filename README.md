# FurniFlow

Furniture project management and design workspace. It is built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 and shadcn/ui, and uses the Supabase cloud project . Docker is not required.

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
| `NEXT_PUBLIC_SUPABASE_URL` | `https:.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Dashboard → Project Settings → API Keys (`sb_publishable_...`) |

Never put the secret key or the service-role key in a `NEXT_PUBLIC_` variable.

## Authentication and roles

Sign-in uses Supabase Auth (email and password). Each user has a `profiles` row, created automatically, and one or more roles in `user_roles`:

| Role | Access |
| --- | --- |
| `admin` | Everything in their own firm, including costs (`project_financials`), customers, users and audit logs |
| `employee` | Projects they are a member of (`project_members`), and those projects' customers |
| `client` | Client portal (`/portal`): only projects explicitly shared with them (`client_shares`), only **published** design versions, quotations shared after sending; never costs, internal notes or manufacturing data |

Staff belong to one firm (`profiles.organization_id` → `organizations`) and never see another firm's data; clients belong to no firm.

Row Level Security enforces these rules in the database. The UI checks (`requireUser`, `<RoleGate>`) only decide what to show. A new account has **no role** until an admin assigns one, and nobody can change their own roles.

### Client portal workflow

1. Admin opens a project → **Client portal** (`/projects/<id>/client`) and either shares it with an existing client account (by email) or creates a single-use invitation link (valid 1–30 days, revocable). FurniFlow sends no emails: copy the link to the client yourself. The client signs in with the invited email address and accepts at `/invite/<token>`; a confirmed account without any role receives the `client` role.
2. A lead/designer or admin clicks **Publish for client review**. The database stores an immutable copy of the current rooms and furniture, records a new project version and moves the project to *waiting for client approval*. A quotation that was sent and shared can be attached to the version.
3. The client reviews the 2D plan and the read-only 3D viewer, the quotation (PDF download, accept/reject/comment) and approves, requests changes or rejects that exact version. Change requests never change the design: staff implement them in the editors and publish a new version.
4. Once the project has published versions, a production order can only be created when the latest version is approved **and** the live design still matches it.

### First admin

1. Supabase Dashboard → Authentication → Users → **Add user**. Use an email and a strong password, and tick *Auto confirm*.
2. In the SQL editor, put the user in a firm and assign the role (`employee` for workers):

   ```sql
   update public.profiles set organization_id = (select id from public.organizations where name = 'Firm name')
   where email = 'you@example.com';

   insert into public.user_roles (user_id, role_id)
   select u.id, r.id from auth.users u, public.roles r
   where u.email = 'you@example.com' and r.key = 'admin';
   ```

3. Recommended: Authentication → Sign In / Providers → turn off **Allow new users to sign up**. Admins create accounts.

### RLS test

`supabase/tests/client_portal_test.sql` covers the client portal the same way (`npx supabase db query --linked -f supabase/tests/client_portal_test.sql`).
`supabase/tests/rls_access_test.sql` checks constraints and per-role access with throwaway users. It always ends with an exception, so the transaction rolls back and nothing is kept. Run it in the SQL editor; the error message is the report (`RLS TEST PASSED (n checks)`).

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
  auth/              Roles, route helpers, server session (getCurrentUser, requireUser)
  validation/        Zod schemas mirroring the database constraints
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
