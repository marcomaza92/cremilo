import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const settings: Record<string, unknown> & { open: string[]; kept: string[] } = JSON.parse(
  readFileSync(join(root, ".kit/merge.json"), "utf8")
);
// The gate matches a code folder as written, from the root.
const inCode = (path: string) => settings.open.some((folder) => path.startsWith(folder));
// Case is ignored, as the gate does.
const kept = (path: string) => settings.kept.some((pattern) => new RegExp(pattern, "i").test(path));

/** A call that signs someone in or out, or code that sets up or writes a session. Only reading the user is neither. */
const SIGNS_IN = [
  // Any use of `auth` but reading the user, which covers keeping it for later.
  /\.auth\b(?!\s*\??\.\s*getUser\b)/i,
  // Taking `auth` out of a client by destructuring.
  /\b(?:const|let|var)\s*\{(?:[^=;]*[{,])?\s*auth\s*[,:}=]/,
  /\bcreateServerClient\b/,
  /\bcookies\b[^;]*from\s*["']next\/headers["']/,
  /\.cookies\s*\.\s*(set|delete)\b/,
];
const signsIn = (code: string) => SIGNS_IN.some((pattern) => pattern.test(code));
/** The gate holds request middleware in every repository, whatever `kept` says. */
const MIDDLEWARE = /(^|\/)(middleware|proxy)\.(js|jsx|mjs|ts|tsx)$/i;

// Tracked files, and new ones that are about to be.
const tracked = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);
const sources = tracked.filter((path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.(test|spec)\./.test(path));

function files(folder: string): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    return entry.isDirectory() ? files(path) : [path];
  });
}

describe("APP-2: only code merges by rule, and not what weakens a check or guards sign-in or data", () => {
  it("lists the folders of app code, its tests and the design mockups, and no other", () => {
    expect(Object.keys(settings).sort()).toEqual(["checks", "into", "kept", "open"]);
    expect(settings.open).toEqual(["app/", "utils/", "types/", "tests/", "designs/"]);
  });

  // A folder that is misspelled, or gone, would have none.
  it.each(settings.open)("has files in %s", (folder) => {
    expect(tracked.some((path) => path.startsWith(folder))).toBe(true);
  });

  it.each([
    // Documents and the checks' own scripts.
    "README.md",
    "tools/new-check.mjs",
    "public/logo.svg",
    "supabase/migrations/1.sql",
    "middleware.ts",
    "new-folder/a.ts",
    // Near misses of a code folder.
    "application/page.tsx",
    "App/page.tsx",
    "src/app/page.tsx",
  ])("leaves %s to the owner, outside the code folders", (path) => {
    expect(inCode(path)).toBe(false);
  });

  it.each([...files("tests/rules"), ...files("app/(auth-layout)"), ...files("utils/supabase"), ...files("utils/e2e")])(
    "keeps %s",
    (path) => {
      expect(kept(path)).toBe(true);
    }
  );

  it.each([
    // The layout rules for designs, whatever their case.
    "designs/README.md",
    "designs/readme.md",
    // What is held by name or folder is held among the designs too.
    "designs/flows/CRE-9/tests/helper.ts",
    "designs/__mocks__/next.ts",
    "designs/flows/CRE-9/types.d.ts",
    // Signing out, under every name an import of it would resolve to.
    ...["ts", "tsx", "js", "jsx", "mjs"].map((extension) => `app/(dashboard-layout)/actions.${extension}`),
    "app/(dashboard-layout)/actions/index.ts",
    "utils/globals/middleware.ts",
    // Lint plugins and check scripts.
    "tools/stylelint-design-tokens.mjs",
    "scripts/check.sh",
    // What tests share, and what would stand in for a module in them.
    "tests/e2e/users.ts",
    "tests/setup.ts",
    "utils/entries/__tests__/fakeDb.ts",
    "__mocks__/next/navigation.ts",
    "utils/__mocks__/supabase.ts",
    // Declarations can loosen what tsc accepts.
    "types/react-actions.d.ts",
    "globals.d.mts",
    // What can switch every check off.
    "pnpm-workspace.yaml",
    "pnpmfile.cjs",
    "mise.local.toml",
    "mise.ci.toml",
    "mise/config.toml",
    "mise-tasks/test",
    "stryker.conf.json",
    ".stryker.conf.mjs",
    "eslint-suppressions.json",
    "vitest.workspace.ts",
    "skills-lock.json",
    // Inside a folder named like a test, such as a snapshot folder.
    "tests/e2e/smoke.spec.ts-snapshots/home.aria.yml",
    "app/__tests__/a.test.data/rows.json",
    // Also a file named like a test in there, which only the entry for such folders holds.
    "tests/e2e/smoke.spec.ts-snapshots/home.spec.yml",
    "app/__tests__/a.test.data/rows.test.json",
    // Vitest snapshots are what a test expects.
    "app/__tests__/__snapshots__/page.test.tsx.snap",
    "utils/entries/__snapshots__/entries.test.ts.snap",
    // Next.js or Vite takes each of these before a .ts, so the build or the tests would run it in place of a
    // mutation-tested file.
    "utils/entries/entries",
    "utils/entries/entries.js",
    "utils/entries/entries.mjs",
    "utils/entries/entries.mts",
    "utils/entries/entries.tsx",
    "utils/finance/calculateROI.js",
    // Only TypeScript merges by rule in utils/, its tests included.
    "utils/entries/entries.jsx",
    "utils/constants/data.json",
    "utils/entries/__tests__/entries.test.mts",
  ])("keeps %s", (path) => {
    expect(kept(path)).toBe(true);
  });

  it.each([
    // Server code that signs nobody in or out.
    "app/(dashboard-layout)/dashboard/actions.ts",
    "app/(main-layout)/profile/actions.ts",
    "app/api/export/route.ts",
    "app/(dashboard-layout)/dashboard/page.tsx",
    "app/components/DataTable/DataTable.tsx",
    "utils/entries/entries.ts",
    "utils/entries/__tests__/entries.test.ts",
    "app/(dashboard-layout)/config/__tests__/failures.test.tsx",
    "tests/e2e/smoke.spec.ts",
    "types/database.ts",
    "designs/flows/CRE-9/table.empty.tsx",
    "designs/design-system/CRE-9/Button.module.css",
    "designs/cremilo.pen",
    // Only the README at the top of designs/ is the layout rules.
    "designs/flows/README.md",
  ])("lets %s merge by rule", (path) => {
    expect([inCode(path), kept(path)]).toEqual([true, false]);
  });
});

describe("APP-2: server code that signs in, or handles a session, is held under any name", () => {
  it.each([
    "await supabase.auth.signInWithPassword({ email, password });",
    "await supabase.auth.signUp({ email, password });",
    "await supabase.auth.signOut();",
    "await supabase.auth\n  .verifyOtp({ type, token_hash });",
    "await supabase.auth?.exchangeCodeForSession(code);",
    "await db.auth.admin.deleteUser(id);",
    "const client = createServerClient(url, key, options);",
    'import { cookies } from "next/headers";',
    'response.cookies.set("session", token);',
    "const { auth } = client;\nauth.signInWithPassword();",
    "const { from, auth: session } = client;",
    "const a = supabase.auth;",
  ])("sees it in `%s`", (code) => {
    expect(signsIn(code)).toBe(true);
  });

  it.each([
    "const { data } = await supabase.auth.getUser();",
    "const { data: auth } = await db.auth.getUser();\nreturn auth.user.id;",
    'await db.from("transactions").insert(record);',
    'import { headers } from "next/headers";',
    "const name = post.author.name;",
  ])("does not see it in `%s`", (code) => {
    expect(signsIn(code)).toBe(false);
  });

  it("finds it only in held files", () => {
    const found = sources.filter((path) => signsIn(readFileSync(join(root, path), "utf8")));
    expect(found).toContain("app/(auth-layout)/login/actions.ts");
    expect(found).toContain("app/(dashboard-layout)/actions.ts");
    expect(found.filter((path) => !kept(path) && !MIDDLEWARE.test(path))).toEqual([]);
  });
});
