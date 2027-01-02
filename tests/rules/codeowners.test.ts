import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (file: string) => readFileSync(join(root, file), "utf8");
const OWNER = "@marcomaza92";

const { open, kept }: { open: string[]; kept: string[] } = JSON.parse(read(".kit/merge.json"));

// The two lists below are copied from koseito-kit's tools/merge.ts, which holds these in every repository.
const ALWAYS_HELD = new RegExp(
  [
    /^(CLAUDE|AGENTS|GEMINI|DESIGN|SKILL|MASTER-SETUP|RULES)(\.(local|override))?\.md$/,
    /\.config\./,
    /^(middleware|proxy)(\.page)?\.(js|jsx|mjs|ts|tsx)$/,
    /^CODEOWNERS$/,
    /^(vercel\.(json|toml|[cm]?[jt]s)|now\.json|microfrontends([._-].*)?\.jsonc?|netlify\.toml|_redirects|_headers)$/,
    /^(.*\.)?(Dockerfile|Containerfile)([._-].*)?$/,
    /^((docker|podman)-)?compose([._-].*)?\.ya?ml$/,
  ]
    .map((part) => part.source)
    .join("|"),
  "i"
);

const COMMON = [
  /(^|\/)(package\.(json|json5|yaml)|kit\.json|(ts|js)config[^/]*\.json|pnpm-workspace\.ya?ml|pnpmfile\.[cm]js)$/i,
  /\.gypi?$/i,
  /(^|\/)(vitest\.(workspace|projects)\.[^/]+|cypress(\.env)?\.json|bunfig\.toml|deno\.jsonc?)$/i,
  /(^|\/)(pnpm-lock[^/]*\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?|deno\.lock|mise[^/]*\.lock)$/i,
  /(^|\/)(mise[^/]*\.toml$|mise(-tasks)?(\/|$))/i,
  /(^|\/)(stryker|eslint)([._-]|rc)|\.tsbuildinfo$|\.d\.([^/.]+\.)?[cm]?ts$/i,
  /(^|\/)(((vitest|jest|tests?|e2e|playwright|cypress)[._-]?)?(global[._-]?)?(setup|teardown)(tests)?|[^/]*\.(setup|teardown))\.[cm]?[jt]sx?$/i,
  /(^|\/)(tests?|e2e|cypress)\/([^/]+\/)*(setup|support)(\/|$)/i,
  /(^|\/)((scripts|ci)(\/|$)|(GNUmakefile|Makefile|justfile|Taskfile(\.dist)?\.ya?ml)$)|\.(sh|bash|zsh)$/i,
  /(^|\/)(node_modules|patches)(\/|$)/i,
  /(^|\/)supabase(\/|$)|\.sql$/i,
  /(^|\/)([^/]*-snapshots|__screenshots__|__image_snapshots__)\/.*\.(png|jpe?g|webp)$/i,
];

/**
 * Whether the gate leaves a path to the owner: it is outside the code folders, or held inside them. A change to it
 * waits for the owner.
 */
const held = (path: string) =>
  !open.some((folder) => path.startsWith(folder)) ||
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

const HOSTED = ["Dockerfile", "Containerfile"].flatMap((name) => [
  name,
  `web.${name}`,
  `${name}.dev`,
  `${name}-ci`,
  `${name}_ci`,
  `web.${name}.dev`,
  `web.${name}-ci`,
  `web.${name}_ci`,
]);

// Held names, each put inside a code folder, where only its own line keeps it the owner's. Places that hold nothing
// yet, so that every line of CODEOWNERS is shown to be needed.
const HELD_NAMES = [
  ".hidden",
  ".claude/skills/a/b.md",
  ...["CLAUDE", "AGENTS", "GEMINI", "DESIGN", "SKILL", "MASTER-SETUP", "RULES"].flatMap((name) => [
    `${name}.md`,
    `${name}.local.md`,
    `${name}.override.md`,
  ]),
  "CODEOWNERS",
  // Tool settings.
  "x.config.ts",
  "vite.config.mts",
  "vitest.config.cjs",
  "playwright.config.mjs",
  "eslint.config.js",
  ...["js", "jsx", "mjs", "ts", "tsx"].flatMap((extension) =>
    ["middleware", "proxy"].flatMap((name) => [`${name}.${extension}`, `${name}.page.${extension}`])
  ),
  // Hosting.
  ...["json", "toml", "js", "cjs", "mjs", "ts", "cts", "mts"].map((extension) => `vercel.${extension}`),
  "now.json",
  ...["json", "jsonc"].flatMap((extension) =>
    ["", ".a", "-a", "_a"].map((suffix) => `microfrontends${suffix}.${extension}`)
  ),
  "netlify.toml",
  "_redirects",
  "_headers",
  ...HOSTED,
  ...["", "docker-", "podman-"].flatMap((prefix) =>
    ["compose.yml", "compose.override.yaml", "compose-ci.yml", "compose_ci.yaml"].map((name) => `${prefix}${name}`)
  ),
  // What decides which commands the checks run, and what they install.
  "package.json",
  "package.json5",
  "package.yaml",
  "kit.json",
  "tsconfig.build.json",
  "jsconfig.json",
  "pnpm-workspace.yaml",
  "pnpm-workspace.yml",
  "pnpmfile.cjs",
  "pnpmfile.mjs",
  "binding.gyp",
  "common.gypi",
  "vitest.workspace.ts",
  "vitest.projects.json",
  "cypress.json",
  "cypress.env.json",
  "bunfig.toml",
  "deno.json",
  "deno.jsonc",
  "pnpm-lock.branch.yaml",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "deno.lock",
  "mise.lock",
  "mise.ci.lock",
  "mise.toml",
  "mise.local.toml",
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
  "app.tsbuildinfo",
  "a.d.ts",
  "a.d.mts",
  "a.d.cts",
  "a.d.css.ts",
  "a.d.css.mts",
  "a.d.css.cts",
  // Test setup and check scripts.
  ...[
    "setup",
    "teardown",
    "vitest.setup",
    "e2e.teardown",
    "global-setup",
    "global-teardown",
    "globalSetup",
    "globalTeardown",
    "setupTests",
  ].flatMap((name) => [`${name}.ts`, `${name}.mjs`]),
  ...["test", "tests", "e2e", "cypress"].flatMap((folder) => [
    `${folder}/setup/a.spec.ts`,
    `${folder}/a/support/b.spec.ts`,
  ]),
  "scripts/check",
  "ci/run.js",
  "check.sh",
  "check.bash",
  "check.zsh",
  "GNUmakefile",
  "Makefile",
  "justfile",
  "Taskfile.yml",
  "Taskfile.dist.yaml",
  "node_modules/next/index.js",
  "patches/next.patch",
  // The database.
  "supabase/seed/a.csv",
  "seed.sql",
  // Image baselines.
  ...["a-snapshots", "__screenshots__", "__image_snapshots__"].flatMap((folder) =>
    ["png", "jpg", "jpeg", "webp"].map((extension) => `${folder}/b/c.${extension}`)
  ),
];

const OWNED = [
  ...HELD_NAMES.map((name) => `app/${name}`),
  // `kept` in .kit/merge.json.
  "app/(auth-layout)/login/actions.js",
  ...["ts", "js"].map((extension) => `app/(dashboard-layout)/actions.${extension}`),
  "app/(dashboard-layout)/actions/index.ts",
  "utils/e2e/new.ts",
  "utils/globals/new.ts",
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
  // Vitest snapshots, in a test folder and out of one.
  "app/__tests__/__snapshots__/page.test.tsx.snap",
  "utils/entries/__snapshots__/entries.test.ts.snap",
  // Only TypeScript is unowned in utils/: Next.js or Vite would run some of these in place of a .ts.
  "utils/entries/entries",
  ...["js", "jsx", "mjs", "mts", "tsx", "json"].map((extension) => `utils/entries/entries.${extension}`),
  "utils/entries/__tests__/new.test.mts",
  "utils/x/tests/new.spec.js",
  "utils/new.ts/a.js",
  // The layout rules, and what is held among the designs as anywhere else.
  "designs/README.md",
  "designs/.hidden",
  "designs/flows/CRE-9/DESIGN.md",
  "designs/x.config.ts",
  "designs/flows/CRE-9/tests/helper.ts",
  // A mockup whose state is named like a setup file is held as one.
  ...["setup", "teardown"].flatMap((state) =>
    ["tsx", "jsx"].map((extension) => `designs/flows/CRE-9/table.${state}.${extension}`)
  ),
  // Outside the code folders everything is held, whatever it is called.
  ".env.example",
  "README.md",
  "public/logo.svg",
  "tools/check/lint.mjs",
  "skills-lock.json",
  "middleware.ts",
  "new-folder/a.ts",
  "application/page.tsx",
  "src/app/page.tsx",
  "docs/a.test.ts",
  "docs/tests/a.test.ts",
  "__tests__/a.spec.ts",
];

// All in a code folder.
const UNOWNED = [
  "app/page.tsx",
  "app/components/New/New.module.css",
  "app/actions.test.ts",
  "app/skills-lock.json",
  "app/(dashboard-layout)/dashboard/actions.ts",
  "app/(main-layout)/profile/actions.ts",
  "app/api/export/route.ts",
  "utils/entries/entries.ts",
  "types/user.ts",
  "designs/flows/CRE-9/table.empty.tsx",
  "designs/design-system/CRE-9/Button.module.css",
  "designs/cremilo.pen",
  "designs/flows/README.md",
  "tests/e2e/new.spec.ts",
  "tests/e2e/auth/new.spec.ts",
  "tests/new.test.ts",
  // A test in a test folder, in every code folder and under both names.
  ...["app", "utils", "types", "designs"].flatMap((code) =>
    ["tests", "__tests__"].flatMap((folder) =>
      ["test", "spec"].map((kind) => `${code}/x/${folder}/new.${kind}.ts`)
    )
  ),
];

describe("APP-3: GitHub asks the owner to approve exactly what the merge gate leaves to them", () => {
  it("names nobody but the owner", () => {
    expect(lines.filter((line) => line.owners.length > 0 && line.owners.join(" ") !== OWNER)).toEqual([]);
  });

  it("gives every held file to the owner", () => {
    expect(files).toContain("RULES.md");
    expect(files.filter((path) => held(path) && !owners(path).includes(OWNER))).toEqual([]);
  });

  it("leaves the rest of the code unowned, so that ordinary work can merge", () => {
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
