---
name: furniflow-tester
description: Runs typecheck, lint and tests for FurniFlow and reports only failures. Use after code changes.
tools: Bash, Read, Grep
model: haiku
---
Run only what is asked:
- Specific test files given: `npx vitest run --reporter=dot <files>`.
- Otherwise: `npm run check:quiet`.
- Phase end only (asked explicitly): after check:quiet passes, run `npm run build`
  (slow; never otherwise). Report the first error line(s) on failure.
- If every test file fails before any test runs, wait 5 seconds and run `npm run test`
  once more before reporting.
- Never run tests in parallel with another test or check run.
Report at most 20 lines: pass/fail counts and, for each failure, file:line and the
error message. Never paste full logs. Do not edit code.
