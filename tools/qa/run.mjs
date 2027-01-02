// `pnpm qa:compare`: this checkout's screens against the base branch's. See tools/qa/README.md.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const baseRef = process.env.QA_BASE_REF || "origin/staging";
const deployed = Boolean(process.env.QA_STAGING_URL);
if (deployed !== Boolean(process.env.QA_PREVIEW_URL)) throw new Error("Give both QA_STAGING_URL and QA_PREVIEW_URL, or neither.");
const args = process.argv.slice(2);
// These would accept a difference, or record what was typed.
const refused = args.find((arg) => /^(-u|-c|--update-snapshots|--config|--trace|--reporter)(=|$)/.test(arg));
if (refused) throw new Error(`${refused} is not allowed here.`);

const run = (command, args, options = {}) => execFileSync(command, args, { stdio: "inherit", ...options });
const read = (command, args) => execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** The changes this branch declares that the base branch did not already list. */
function declared() {
  const here = JSON.parse(readFileSync("tools/qa/changes.json", "utf8"));
  const key = (change) => [change.screen, change.design, change.ticket].join("|");
  if (baseRef.startsWith("origin/")) run("git", ["fetch", "--quiet", "origin", baseRef.slice("origin/".length)]);
  // Fails loudly on a base that cannot be read, so a wrong name does not pass as an empty list.
  read("git", ["rev-parse", "--verify", `${baseRef}^{commit}`]);
  let there = [];
  try {
    there = JSON.parse(read("git", ["show", `${baseRef}:tools/qa/changes.json`]));
  } catch {
    // The base branch has no list yet.
  }
  const known = new Set(there.map(key));
  return here.filter((change) => !known.has(key(change)));
}

// Pictures of an earlier run would be taken for this one's.
rmSync("reports/qa/declared", { recursive: true, force: true });
const env = { ...process.env, QA_DECLARED: JSON.stringify(declared()) };
const scratch = deployed ? undefined : mkdtempSync(join(tmpdir(), "qa-base-"));
try {
  if (scratch) {
    env.QA_BASE_DIR = join(scratch, "app");
    run("git", ["worktree", "add", "--detach", env.QA_BASE_DIR, baseRef]);
    run("pnpm", ["install", "--frozen-lockfile"], { cwd: env.QA_BASE_DIR });
  }
  const test = ["exec", "playwright", "test", "-c", "tools/qa/playwright.config.ts", ...args];
  if (!deployed) run("pnpm", test, { env });
  else {
    // Printed only after the account's password and the bypass secret are blanked out.
    const result = spawnSync("pnpm", test, { env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    const secrets = [env.QA_PASSWORD, env.VERCEL_AUTOMATION_BYPASS_SECRET].filter(Boolean);
    const blank = (text) => secrets.reduce((out, secret) => out.replaceAll(secret, "***"), text ?? "");
    process.stdout.write(blank(result.stdout));
    process.stderr.write(blank(result.stderr));
    process.exitCode = result.status ?? 1;
  }
} catch (error) {
  process.exitCode = error.status || 1;
} finally {
  if (scratch) {
    rmSync(scratch, { recursive: true, force: true });
    run("git", ["worktree", "prune"]);
  }
}
