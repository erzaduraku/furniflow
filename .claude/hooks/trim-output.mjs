// PostToolUse hook: shortens long shell output before Claude reads it; the full text goes to ~/.claude/trimmed-output.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const LIMIT = 6000;
const HEAD = 2000;
const TAIL = 3500;
const KEEP_MS = 24 * 60 * 60 * 1000;

try {
  const input = JSON.parse(fs.readFileSync(0, "utf8"));
  const res = input.tool_response;
  // Very long output is already saved to a file and previewed by Claude Code itself.
  if (res?.persistedOutputPath) process.exit(0);
  const dir = path.join(os.homedir(), ".claude", "trimmed-output");
  const out = {};

  for (const key of ["stdout", "stderr"]) {
    const text = res?.[key];
    if (typeof text !== "string" || text.length <= LIMIT) continue;
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, `${Date.now()}-${process.pid}-${key}.txt`).replaceAll("\\", "/");
    fs.writeFileSync(file, text, { mode: 0o600 });
    const cut = text.length - HEAD - TAIL;
    out[key] = `${text.slice(0, HEAD)}\n\n[... ${cut} characters cut by the trim-output hook. Full output: ${file} - search it or read only the lines you need ...]\n\n${text.slice(-TAIL)}`;
  }

  if (Object.keys(out).length) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: "PostToolUse", updatedToolOutput: { ...res, ...out } },
      }),
    );
    for (const name of fs.readdirSync(dir)) {
      const old = path.join(dir, name);
      if (Date.now() - fs.statSync(old).mtimeMs > KEEP_MS) fs.unlinkSync(old);
    }
  }
} catch {
  // On any problem Claude simply sees the original output.
}
