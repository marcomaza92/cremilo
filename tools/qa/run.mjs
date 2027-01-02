// `pnpm qa:compare`: this checkout's screens against the base branch's. See tools/qa/README.md.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const baseRef = process.env.QA_BASE_REF || "origin/staging";
const deployed = Boolean(process.env.QA_STAGING_URL);
if (deployed && !process.env.QA_PREVIEW_URL) throw new Error("Give QA_PREVIEW_URL along with QA_STAGING_URL.");

const run = (command, args, options = {}) => execFileSync(command, args, { stdio: "inherit", ...options });
const read = (command, args) => execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** The changes this branch declares that the base branch did not already list. */
function declared() {
  const here = JSON.parse(readFileSync("app/qa-changes.json", "utf8"));
  // Fails loudly on a base that cannot be read, so a wrong name does not pass as an empty list.
  read("git", ["rev-parse", "--verify", `${baseRef}^{commit}`]);
  let there = [];
  try {
    there = JSON.parse(read("git", ["show", `${baseRef}:app/qa-changes.json`]));
  } catch {
    // The base branch has no list yet.
  }
  const known = new Set(there.map((change) => JSON.stringify(change)));
  return here.filter((change) => !known.has(JSON.stringify(change)));
}

const env = { ...process.env, QA_DECLARED: JSON.stringify(declared()) };
const scratch = deployed ? undefined : mkdtempSync(join(tmpdir(), "qa-base-"));
try {
  if (scratch) {
    env.QA_BASE_DIR = join(scratch, "app");
    run("git", ["worktree", "add", "--detach", env.QA_BASE_DIR, baseRef]);
    run("pnpm", ["install", "--frozen-lockfile"], { cwd: env.QA_BASE_DIR });
  }
  run("pnpm", ["exec", "playwright", "test", "-c", "tools/qa/playwright.config.ts", ...process.argv.slice(2)], { env });
} catch (error) {
  process.exitCode = error.status || 1;
} finally {
  if (scratch) {
    rmSync(scratch, { recursive: true, force: true });
    run("git", ["worktree", "prune"]);
  }
}
