import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (file: string) => readFileSync(join(root, file), "utf8");
const OWNER = "@marcomaza92";

const { kept }: { kept: string[] } = JSON.parse(read(".kit/merge.json"));

/** What the merge gate holds in every repository, matched against the file's name, in any case. */
const NAMES = [
  /^(CLAUDE|AGENTS|GEMINI|DESIGN|SKILL|MASTER-SETUP|RULES)\.md$/i,
  /\.config\./i,
  /^middleware\.ts$/i,
  /^(package|package-lock|npm-shrinkwrap|skills-lock|kit)\.json$/i,
  /^pnpm-lock\.yaml$|\.lockb?$/i,
  /^mise\.toml$/i,
  /^tsconfig.*\.json$/i,
  /\.sql$/i,
];

/** Whether the held list matches a path: a change to it waits for the owner. */
const held = (path: string) =>
  path.split("/").some((part) => part.startsWith(".")) ||
  NAMES.some((name) => name.test(path.slice(path.lastIndexOf("/") + 1))) ||
  /^supabase\//i.test(path) ||
  kept.some((pattern) => new RegExp(pattern, "i").test(path));

/** The part of CODEOWNERS syntax this repository uses: `*`, `**`, a leading `/` and a trailing `/`. */
function matcher(pattern: string): RegExp {
  // Anything else would be read differently here than by GitHub.
  if (!/^[\w.()/*-]+$/.test(pattern)) throw new Error(`cannot read the CODEOWNERS pattern ${pattern}`);
  const folder = pattern.endsWith("/");
  const body = pattern.replace(/\/$/, "");
  const parts = body.replace(/^\//, "").split("/");
  // A slash before the end ties a pattern to the root.
  const start = body.includes("/") ? "^" : "^(.*/)?";
  const middle = parts
    .map((part, index) => {
      const last = index === parts.length - 1;
      if (part === "**") return last ? ".*" : "(.*/)?";
      return part.replace(/[.()]/g, "\\$&").replace(/\*/g, "[^/]*") + (last ? "" : "/");
    })
    .join("");
  return new RegExp(`${start}${middle}${folder ? "/" : "$"}`);
}

const lines = read(".github/CODEOWNERS")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"))
  .map((line) => {
    const [pattern = "", ...owners] = line.split(/\s+/);
    return { pattern: matcher(pattern), owners };
  });

/** As GitHub does: the last line that matches decides, and one with no owner leaves the file unowned. */
const owners = (path: string) => lines.filter(({ pattern }) => pattern.test(path)).at(-1)?.owners ?? [];

// Tracked files, and new ones that are about to be.
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);

describe("APP-3: GitHub asks the owner to approve exactly what the held list matches", () => {
  it("names nobody but the owner", () => {
    expect(lines.filter((line) => line.owners.length > 0 && line.owners.join(" ") !== OWNER)).toEqual([]);
  });

  it("gives every held file to the owner", () => {
    expect(files).toContain("RULES.md");
    expect(files.filter((path) => held(path) && !owners(path).includes(OWNER))).toEqual([]);
  });

  it("leaves every other file unowned, so that ordinary work can merge", () => {
    expect(files.filter((path) => !held(path) && owners(path).length > 0)).toEqual([]);
  });

  // Places that hold nothing yet.
  it.each([
    ".env.example",
    "app/.hidden",
    ".claude/skills/a/b.md",
    "docs/CLAUDE.md",
    "docs/AGENTS.md",
    "docs/GEMINI.md",
    "docs/DESIGN.md",
    "docs/SKILL.md",
    "docs/MASTER-SETUP.md",
    "docs/RULES.md",
    "app/x.config.ts",
    "app/middleware.ts",
    "app/package.json",
    "app/package-lock.json",
    "yarn.lock",
    "kit.json",
    "app/mise.toml",
    "tsconfig.build.json",
    "seed.sql",
    "supabase/seed/a.csv",
    "app/api/export/route.ts",
    "app/actions.ts",
    "tools/check/lint.mjs",
    "scripts/check.sh",
    "tests/setup.ts",
    "tests/e2e/fixtures/a.json",
    "tests/rules/new.test.ts",
    "tests/e2e/x.config.test.ts",
    "utils/entries/__tests__/fakeDb.ts",
    "app/tests/helper.ts",
    "__mocks__/next.ts",
    "utils/__mocks__/a/b.ts",
    "types/a.d.ts",
    "a.d.mts",
    "a.d.cts",
  ])("owns %s", (path) => {
    expect(held(path)).toBe(true);
    expect(owners(path)).toEqual([OWNER]);
  });

  it.each([
    "app/page.tsx",
    "app/components/New/New.module.css",
    "app/actions.test.ts",
    "utils/entries/entries.ts",
    "utils/entries/__tests__/new.test.ts",
    "app/x/__tests__/new.spec.tsx",
    "tests/e2e/new.spec.ts",
    "tests/e2e/auth/new.spec.ts",
    "designs/flows/CRE-9/table.empty.tsx",
    "public/logo.svg",
    "README.md",
    "types/user.ts",
  ])("does not own %s", (path) => {
    expect(held(path)).toBe(false);
    expect(owners(path)).toEqual([]);
  });
});
