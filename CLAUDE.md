# Global rules (all projects)

## Output
- Be brief. No intros, recaps or "here's what I did" summaries unless asked.
- Don't explain code unless asked. Show only changed parts, never whole files.
- If the request is ambiguous, ask ONE short question instead of guessing and redoing work.

## Reading files
- Start from the project's AGENTS.md / README / status file, then go where the task points. Don't scan the whole repo.
- Search first (`rg`/grep, glob), then read only the needed lines. Never read a whole large file "to understand it".
- Never read: `node_modules/`, `.next/`, `out/`, `build/`, `dist/`, `coverage/`, `.turbo/`, `.vercel/`,
  lock files, `*.map`, `*.tsbuildinfo`, minified files, images/fonts in `public/`, `.env*` files.
- Exception: `node_modules/next/dist/docs/` — one relevant page at a time, when a Next.js API is unclear.
- Generated files (DB types, API clients): grep for what you need, never read whole, never edit by hand.
- Don't re-read a file you just read or edited.

## Editing
- Smallest change that solves the task. Edit in place; no full-file rewrites.
- Don't refactor, rename, reformat or "clean up" code you weren't asked to touch.
- No extra comments, docs, README changes or tests unless asked.
- Follow the patterns already in the codebase (folders, naming, imports, styling).
- Don't install, upgrade or remove packages without asking.

## Commands
- I work on Windows PowerShell; write commands for it unless the project says otherwise.
- Verify with typecheck (`tsc --noEmit` or the project's script), lint on changed files only, and tests if they exist.
- Don't run the dev server unless asked. Run build only at phase end or when asked.
- Keep output short (`| Select-Object -Last 30`, or `| tail -n 30` in bash). Never dump full logs.
- If a command fails twice the same way, stop and report instead of looping.
- Never run commands that change remote things (deploy, `db push`, `git push`, migrations on a cloud DB) without asking.

## Next.js / React
- App Router. Server Components by default; `"use client"` only for state, effects or browser APIs, at leaf level.
- Fetch data in Server Components; mutate with Server Functions (Server Actions). No data fetching in `useEffect`.
- Use `next/image`, `next/link`, `next/font`. Route handlers only when a Server Function won't do.
- Next 16+: `proxy.ts`, not `middleware.ts`. If an API looks unfamiliar, check the bundled docs instead of guessing.
- TypeScript strict; no `any` unless unavoidable.

## shadcn/ui, Tailwind
- Add components with `npx shadcn add <name>`; don't hand-edit `components/ui/`. Check `components.json` for the style/base library.
- Use `cn()` for class merging. Tailwind 4: config lives in CSS (`globals.css`), not `tailwind.config.js`.

## Supabase (when used)
- Server client created per request; browser client only in client components.
- Schema changes only through migration files; every new table gets RLS + policies. Regenerate types after.
- Secret/service-role keys never in `NEXT_PUBLIC_` vars or client code.

## Token budget
- Never read types/database.ts in full; grep for the table name and read only that range.
- Design screens: in the main conversation, use furniflow-design-reader instead of reading .dc.html files directly. The furniflow-design-reader agent itself does read them.
- Tests: furniflow-tester with check:quiet; full check only at phase end.
- End of every phase: `npm run build` must pass (slow — phase end only, after the checks).
- Run only one test/check process at a time.
- Migrations: furniflow-db-reviewer before showing me SQL. Before commit: furniflow-reviewer.
- Short replies, no recaps. One phase per session.

## Branches and pull requests
- One branch per prompt or feature: feat/<n>-<short-english-name> (fixes: fix/<short-english-name>).
  Branch names must be English, lowercase kebab-case.
  Start from an up-to-date main: git switch main && git pull && git switch -c <branch>.
- At the end (check:quiet + build + review green) ask me exactly: "Push and open PR?"
  Only after I say yes: git push -u origin <branch>, then gh pr create --base main with:
  what was built (bullets), migrations (file names + whether pushed to the remote DB),
  test results and how it was tested (only what really ran; say what was not tested),
  how to test (3-5 steps), what differs from the design.
- Fill the PR template in English; the 'What changed' block is added by GitHub Actions, never write or edit it.
- Never merge, never push to main, never force-push. I merge on GitHub after the Vercel preview is green.
- One prompt per PR; split if a PR would touch more than ~60 files.

# Compact instructions
When compacting, keep: current phase, files changed, open questions, test status. Drop file contents and logs.