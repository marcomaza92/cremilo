import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const settings: Record<string, unknown> & { kept: string[] } = JSON.parse(
  readFileSync(join(root, ".kit/merge.json"), "utf8")
);
// Case is ignored, as the gate does.
const kept = (path: string) => settings.kept.some((pattern) => new RegExp(pattern, "i").test(path));

function files(folder: string): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    return entry.isDirectory() ? files(path) : [path];
  });
}

describe("APP-2: what weakens a check, or guards sign-in or data, waits for the owner", () => {
  it("merges everything else by rule, so it has no list of open places", () => {
    expect(Object.keys(settings).sort()).toEqual(["checks", "into", "kept"]);
  });

  it.each([...files("tests/rules"), ...files("app/(auth-layout)"), ...files("utils/supabase"), ...files("utils/e2e")])(
    "keeps %s",
    (path) => {
      expect(kept(path)).toBe(true);
    }
  );

  it.each([
    "app/(dashboard-layout)/actions.ts",
    "app/(dashboard-layout)/dashboard/actions.ts",
    "app/(main-layout)/profile/actions.ts",
    "app/api/export/route.ts",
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
  ])("keeps %s", (path) => {
    expect(kept(path)).toBe(true);
  });

  it.each([
    "app/(dashboard-layout)/dashboard/page.tsx",
    "app/components/DataTable/DataTable.tsx",
    "utils/entries/entries.ts",
    "utils/entries/__tests__/entries.test.ts",
    "app/(dashboard-layout)/config/__tests__/failures.test.tsx",
    "tests/e2e/smoke.spec.ts",
    "types/database.ts",
    "designs/flows/CRE-9/table.empty.tsx",
    "designs/README.md",
    "README.md",
  ])("lets %s merge by rule", (path) => {
    expect(kept(path)).toBe(false);
  });
});
