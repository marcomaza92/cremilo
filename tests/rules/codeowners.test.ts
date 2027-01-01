import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (file: string) => readFileSync(join(root, file), "utf8");
const OWNER = "@marcomaza92";

const { kept }: { kept: string[] } = JSON.parse(read(".kit/merge.json"));

// The two lists below are copied from koseito-kit's tools/merge.ts, which holds these in every repository.
const ALWAYS_HELD =
  /^(CLAUDE|AGENTS|GEMINI|DESIGN|SKILL|MASTER-SETUP|RULES)\.md$|\.config\.|^(middleware|proxy)\.(js|jsx|mjs|ts|tsx)$|^(vercel\.json|netlify\.toml)$|^(.*\.)?Dockerfile([._-].*)?$|^(docker-)?compose([._-].*)?\.ya?ml$/i;

const COMMON = [
  /(^|\/)(package\.(json|json5|yaml)|kit\.json|(ts|js)config[^/]*\.json|pnpm-workspace\.yaml|pnpmfile\.[cm]js)$/i,
  /(^|\/)(pnpm-lock[^/]*\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?|deno\.lock|mise\.lock)$/i,
  /(^|\/)(mise[^/]*\.toml$|mise(-tasks)?(\/|$))/i,
  /(^|\/)(stryker|eslint)([._-]|rc)|\.tsbuildinfo$|\.d\.([^/.]+\.)?[cm]?ts$/i,
  /(^|\/)(((vitest|jest|tests?|e2e|playwright|cypress)[._-]?)?(global[._-]?)?(setup|teardown)(tests)?|[^/]*\.(setup|teardown))\.[cm]?[jt]sx?$/i,
  /(^|\/)(tests?|e2e|cypress)\/([^/]+\/)*(setup|support)(\/|$)/i,
  /(^|\/)((scripts|ci)(\/|$)|(GNUmakefile|Makefile|justfile|Taskfile\.ya?ml)$)|\.(sh|bash|zsh)$/i,
  /(^|\/)(node_modules|patches)(\/|$)/i,
  /(^|\/)supabase(\/|$)|\.sql$/i,
  /(^|\/)([^/]*-snapshots|__screenshots__|__image_snapshots__)\/.*\.(png|jpe?g|webp)$/i,
];

/** Whether the held list matches a path: a change to it waits for the owner. */
const held = (path: string) =>
  path.split("/").some((part) => part.startsWith(".")) ||
  ALWAYS_HELD.test(path.slice(path.lastIndexOf("/") + 1)) ||
  COMMON.some((pattern) => pattern.test(path)) ||
  kept.some((pattern) => new RegExp(pattern, "i").test(path));

/**
 * The part of CODEOWNERS syntax this repository uses: `*`, `**`, a leading `/` and a trailing `/`. As in a
 * gitignore file, a pattern that matches a folder takes everything in it.
 */
function matcher(pattern: string): RegExp {
  // Anything else would be read differently here than by GitHub, which also does not let `docs/*` go deeper.
  if (!/^[\w.()/*-]+$/.test(pattern) || /\/\*+$/.test(pattern)) {
    throw new Error(`cannot read the CODEOWNERS pattern ${pattern}`);
  }
  const folder = pattern.endsWith("/");
  const body = pattern.replace(/\/$/, "");
  const parts = body.replace(/^\//, "").split("/");
  // A slash before the end ties a pattern to the root.
  const start = body.includes("/") ? "^" : "^(.*/)?";
  const middle = parts
    .map((part, index) => {
      if (part === "**") return "(.*/)?";
      return part.replace(/[.()]/g, "\\$&").replace(/\*/g, "[^/]*") + (index === parts.length - 1 ? "" : "/");
    })
    .join("");
  return new RegExp(`${start}${middle}${folder ? "/" : "(/|$)"}`);
}

const lines = read(".github/CODEOWNERS")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"))
  .map((line) => {
    const [pattern = "", ...owners] = line.split(/\s+/);
    return { line, pattern: matcher(pattern), owners };
  });

/** As GitHub does: the last line that matches decides, and one with no owner leaves the file unowned. */
const owners = (path: string) =>
  lines.filter(({ pattern }) => pattern.test(path)).at(-1)?.owners ?? [];

// Tracked files, and new ones that are about to be.
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);

const SETUP_NAMES = [
  "setup",
  "teardown",
  "vitest.setup",
  "e2e.teardown",
  "global-setup",
  "global-teardown",
  "globalSetup",
  "globalTeardown",
  "setupTests",
];

// Places that hold nothing yet, so that every line of CODEOWNERS is shown to be needed.
const OWNED = [
  ".env.example",
  "app/.hidden",
  ".claude/skills/a/b.md",
  ...["CLAUDE", "AGENTS", "GEMINI", "DESIGN", "SKILL", "MASTER-SETUP", "RULES"].map((name) => `docs/${name}.md`),
  // Tool settings.
  "app/x.config.ts",
  "vite.config.mts",
  "vitest.config.cjs",
  "playwright.config.mjs",
  "eslint.config.js",
  ...["js", "jsx", "mjs", "ts", "tsx"].flatMap((extension) => [
    `app/middleware.${extension}`,
    `proxy.${extension}`,
  ]),
  // Hosting.
  "vercel.json",
  "netlify.toml",
  "Dockerfile",
  "web.Dockerfile",
  "Dockerfile.dev",
  "Dockerfile-ci",
  "Dockerfile_ci",
  "web.Dockerfile.dev",
  "web.Dockerfile-ci",
  "web.Dockerfile_ci",
  ...["", "docker-"].flatMap((prefix) =>
    ["compose.yml", "compose.override.yaml", "compose-ci.yml", "compose_ci.yaml"].map((name) => `${prefix}${name}`)
  ),
  // What decides which commands the checks run, and what they install.
  "app/package.json",
  "package.json5",
  "package.yaml",
  "kit.json",
  "tsconfig.build.json",
  "jsconfig.json",
  "pnpm-workspace.yaml",
  "pnpmfile.cjs",
  "pnpmfile.mjs",
  "pnpm-lock.branch.yaml",
  "app/package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "deno.lock",
  "mise.lock",
  "skills-lock.json",
  "mise.toml",
  "mise.local.toml",
  "app/mise.ci.toml",
  "mise/config.toml",
  "mise-tasks/test",
  // What a check reports.
  "stryker.conf.json",
  "stryker.conf.mjs",
  "stryker-ci.json",
  "stryker_ci.json",
  "strykerrc",
  "eslint-suppressions.json",
  "eslint.json",
  "eslint_ci.json",
  "eslintrc.json",
  "vitest.workspace.ts",
  "app.tsbuildinfo",
  "types/a.d.ts",
  "a.d.mts",
  "a.d.cts",
  "a.d.css.ts",
  "a.d.css.mts",
  "a.d.css.cts",
  // Test setup and check scripts.
  ...SETUP_NAMES.flatMap((name) => [`app/${name}.ts`, `app/${name}.mjs`]),
  ...["test", "tests", "e2e", "cypress"].flatMap((folder) => [
    `${folder}/setup/a.spec.ts`,
    `${folder}/a/support/b.spec.ts`,
  ]),
  "scripts/check",
  "app/ci/run.js",
  "check.sh",
  "check.bash",
  "check.zsh",
  "GNUmakefile",
  "Makefile",
  "justfile",
  "Taskfile.yml",
  "app/node_modules/next/index.js",
  "patches/next.patch",
  // The database.
  "supabase/seed/a.csv",
  "seed.sql",
  // Image baselines.
  ...["a-snapshots", "__screenshots__", "__image_snapshots__"].flatMap((folder) =>
    ["png", "jpg", "jpeg", "webp"].map((extension) => `app/${folder}/b/c.${extension}`)
  ),
  // `kept` in .kit/merge.json.
  "app/(auth-layout)/login/actions.js",
  ...["ts", "js"].map((extension) => `app/(dashboard-layout)/actions.${extension}`),
  "app/(dashboard-layout)/actions/index.ts",
  "utils/e2e/new.ts",
  "utils/globals/new.ts",
  "tools/check/lint.mjs",
  "__mocks__/next.ts",
  "utils/__mocks__/a/b.ts",
  // Test folders.
  "app/tests/helper.ts",
  "tests/e2e/fixtures/a.json",
  "tests/rules/new.test.ts",
  "tests/e2e/x.config.test.ts",
  "utils/entries/__tests__/fakeDb.ts",
  // A folder named like a test is not a test: what is in it stays held.
  "tests/e2e/smoke.spec.ts-snapshots/home-chromium-darwin.png",
  "tests/e2e/smoke.spec.ts-snapshots/home.aria.yml",
  "tests/a.test.data/rows.json",
  "app/__tests__/a.test.data/rows.json",
  "app/__tests__/a.spec.ts-snapshots/home.txt",
];

const UNOWNED = [
  "app/page.tsx",
  "app/components/New/New.module.css",
  "app/actions.test.ts",
  "app/(dashboard-layout)/dashboard/actions.ts",
  "app/(main-layout)/profile/actions.ts",
  "app/api/export/route.ts",
  "utils/entries/entries.ts",
  "utils/entries/__tests__/new.test.ts",
  "app/x/__tests__/new.spec.tsx",
  "tests/e2e/new.spec.ts",
  "tests/e2e/auth/new.spec.ts",
  "tests/new.test.ts",
  "app/x/__tests__/new.test.ts",
  "designs/flows/CRE-9/table.empty.tsx",
  "public/logo.svg",
  "README.md",
  "types/user.ts",
];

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

  it.each(OWNED)("owns %s", (path) => {
    expect(held(path)).toBe(true);
    expect(owners(path)).toEqual([OWNER]);
  });

  it.each(UNOWNED)("does not own %s", (path) => {
    expect(held(path)).toBe(false);
    expect(owners(path)).toEqual([]);
  });

  // With each line needed by some path above, taking any line out fails a test.
  it("has no line that could be taken out unnoticed", () => {
    const needed = new Set(
      [...OWNED, ...UNOWNED].flatMap((path) => {
        const [before, last] = [undefined, ...lines.filter(({ pattern }) => pattern.test(path))].slice(-2);
        // Without the last match, the one before decides. The line is needed where that changes the owner.
        return last && (before?.owners ?? []).join() !== last.owners.join() ? [last] : [];
      })
    );
    expect(lines.filter((line) => !needed.has(line)).map(({ line }) => line)).toEqual([]);
  });

  it.each([
    ["**/tests/**/*.spec.*", "tests/a.spec.ts-snapshots/b.png", true],
    ["tools", "a/tools/b/c", true],
    ["tools/", "tools", false],
    ["/tools/", "a/tools/b", false],
    ["*.sql", "a/b.sqlite", false],
  ])("reads `%s` against `%s` as GitHub does", (pattern, path, matches) => {
    expect(matcher(pattern).test(path)).toBe(matches);
  });
});
