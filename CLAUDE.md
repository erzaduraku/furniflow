# Global rules (all projects)

## Output
- Be brief: no intros, recaps or "what I did" summaries unless asked.
- No code explanations unless asked. Show changed parts only, never whole files.
- Ambiguous request → ask ONE short question; don't guess.

## Reading files
- Start at AGENTS.md / README / status file, then follow the task. No repo-wide scans.
- Search first (`rg`, glob), read only needed lines; never a whole large file.
- Never read: `node_modules/`, `.next/`, `out/`, `build/`, `dist/`, `coverage/`, `.turbo/`, `.vercel/`, lock files, `*.map`, `*.tsbuildinfo`, minified files, images/fonts in `public/`, `.env*`.
  - Exception: `node_modules/next/dist/docs/`, one relevant page at a time, when a Next.js API is unclear.
- Generated files (DB types, API clients): grep only; never read whole or hand-edit.
- Don't re-read files just read or edited.

## Editing
- Smallest change that solves the task. Edit in place; no full-file rewrites.
- No unasked refactors, renames, reformatting or cleanup.
- No unasked comments, docs, README changes or tests.
- Follow codebase patterns (folders, naming, imports, styling).
- Ask before installing, upgrading or removing packages.

## Commands
- Windows PowerShell unless the project says otherwise.
- Verify: typecheck (`tsc --noEmit` or project script), lint changed files only, related tests if any.
- NEVER dump long terminal/test output:
  - Always use quiet flags (`--silent`, `--onlyFailures`, `-q`, `check:quiet`).
  - Pipe long output: `| Select-String -Pattern "error|fail|ERR|FAIL" -Context 1,3` or `| Select-Object -Last 30` (bash: `| tail -n 30`).
  - Huge build/test logs: `> .tmp.log 2>&1`, then grep errors only; never read the whole log. Delete it after.
  - Tests: only the file related to the change; full suite only at phase end.
  - `git diff --stat` or `git diff -- <file>`, never bare `git diff`.
- No dev server unless asked. Build only at phase end or when asked.
- Command fails twice the same way → stop and report.
- Ask before anything that changes remote state (deploy, `db push`, `git push`, cloud DB migrations).

## Next.js / React
- App Router; Server Components by default. `"use client"` only for state, effects or browser APIs, at leaf level.
- Fetch in Server Components; mutate with Server Actions. No data fetching in `useEffect`.
- Use `next/image`, `next/link`, `next/font`. Route handlers only if a Server Action won't do.
- Next 16+: `proxy.ts`, not `middleware.ts`. Unfamiliar API → check bundled docs, don't guess.
- TypeScript strict; no `any` unless unavoidable.

## shadcn/ui, Tailwind
- Add via `npx shadcn add <name>`; don't hand-edit `components/ui/`. Check `components.json` for style/base library.
- Merge classes with `cn()`. Tailwind 4: config in CSS (`globals.css`), not `tailwind.config.js`.

## Supabase (when used)
- Server client per request; browser client only in client components.
- Schema changes only via migration files; every new table gets RLS + policies. Regenerate types after.
- Secret/service-role keys never in `NEXT_PUBLIC_` vars or client code.

## Token budget
- `types/database.ts`: never read in full; grep the table name, read that range only.
- Design screens: in main conversation use furniflow-design-reader, not `.dc.html` files (that agent does read them).
- Tests via furniflow-tester: related test file while working; `check:quiet` before PR; full `check` only at phase end.
- Phase end: after checks, `npm run build` must pass (slow; phase end only).
- One test/check process at a time.
- Migrations: furniflow-db-reviewer before showing me SQL. Before commit: furniflow-reviewer.
- Short replies, no recaps. One phase per session.

## Branches and pull requests
- One branch per prompt/feature: `feat/<n>-<name>` (fixes: `fix/<name>`), short English lowercase kebab-case, from up-to-date main: `git switch main && git pull && git switch -c <branch>`.
- When check:quiet + build + review are green, ask exactly: "Push and open PR?" Only after yes: `git push -u origin <branch>`, then `gh pr create --base main` with:
  - what was built (bullets)
  - migrations (file names + whether pushed to remote DB)
  - test results and how tested (only what really ran; say what wasn't)
  - how to test (3-5 steps)
  - differences from design
- Fill the PR template in English; never write or edit the 'What changed' block (GitHub Actions adds it).
- Never merge, push to main or force-push. I merge on GitHub after the Vercel preview is green.
- One prompt per PR; split if >~60 files.

# Compact instructions
When compacting, keep: current phase, files changed, open questions, test status. Drop file contents and logs.
