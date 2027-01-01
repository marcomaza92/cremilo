import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";
import { afterAll, describe, expect, it, vi } from "vitest";

/** ESLint 8 ships no types; this is the part used here. */
interface EslintModule {
  ESLint: new (options: { cwd: string }) => {
    isPathIgnored(file: string): Promise<boolean>;
    calculateConfigForFile(file: string): Promise<{ rules: Record<string, unknown[]> }>;
  };
}

const root = fileURLToPath(new URL("../../", import.meta.url));

// Loading ESLint or Stylelint for the first time takes far longer on a busy machine than a test does.
vi.setConfig({ testTimeout: 60_000 });

const SECTIONS = ["design-system", "flows"];
const TICKET = /^[A-Z][A-Z0-9]*-[0-9]+$/;
const KEBAB = "[a-z0-9]+(-[a-z0-9]+)*";
// Not `test` or `spec` as a state: vitest would run the mockup as a test.
const MOCKUP = new RegExp(`^${KEBAB}\\.(?!(test|spec)\\.tsx$)${KEBAB}\\.tsx$`);
const COMPONENT = /^[A-Z][A-Za-z0-9]*\.tsx$/;
const STYLES = /^[^.].*\.module\.css$/;

/** What is in a folder. macOS writes `.DS_Store` by itself and git ignores it. */
const entries = (folder: string) =>
  readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.name !== ".DS_Store");

/** Every path under a `designs/` folder that the layout has no place for. A link counts as neither file nor folder. */
function misplaced(designs: string): string[] {
  return entries(designs).flatMap((top) => {
    if (top.isFile() && (top.name === "README.md" || top.name.endsWith(".pen"))) return [];
    if (!top.isDirectory() || !SECTIONS.includes(top.name)) return [top.name];
    return entries(join(designs, top.name)).flatMap((ticket) => {
      const folder = `${top.name}/${ticket.name}`;
      if (!ticket.isDirectory() || !TICKET.test(ticket.name)) return [folder];
      return entries(join(designs, folder)).flatMap((file) => {
        const named =
          MOCKUP.test(file.name) ||
          STYLES.test(file.name) ||
          (top.name === "design-system" && COMPONENT.test(file.name));
        return file.isFile() && named ? [] : [`${folder}/${file.name}`];
      });
    });
  });
}

const made: string[] = [];
afterAll(() => made.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** A throwaway `designs/` folder holding these files; a path ending in `/` is an empty folder. */
function designs(...paths: string[]) {
  const folder = mkdtempSync(join(tmpdir(), "designs-"));
  made.push(folder);
  for (const path of paths) {
    const full = join(folder, path);
    mkdirSync(path.endsWith("/") ? full : dirname(full), { recursive: true });
    if (!path.endsWith("/")) writeFileSync(full, "");
  }
  return folder;
}

describe("APP-1: designs/ is organised like the Pen.dev file", () => {
  it("holds in this repository", () => {
    expect(misplaced(join(root, "designs"))).toEqual([]);
  });

  it("takes mockups and their styles in a ticket folder", () => {
    const folder = designs(
      ".DS_Store",
      "README.md",
      "cremilo.pen",
      "flows/CRE-71/rate-form.saving.tsx",
      "flows/CRE-71/rate-form.module.css",
      "flows/CRE-71/config.empty-320.tsx",
      "design-system/CRE-9/data-table.loading.tsx",
      "design-system/CRE-9/DataTable.tsx",
      "design-system/CRE-9/DataTable.module.css"
    );
    expect(misplaced(folder)).toEqual([]);
  });

  it.each([
    ["notes.md", "notes.md"],
    ["rate-form.saving.tsx", "rate-form.saving.tsx"],
    ["components/CRE-9/DataTable.tsx", "components"],
    ["Flows/CRE-9/table.empty.tsx", "Flows"],
    ["old.pen/", "old.pen"],
    ["flows", "flows"],
    ["flows/table.empty.tsx", "flows/table.empty.tsx"],
    ["flows/config/table.empty.tsx", "flows/config"],
    ["flows/cre-9/table.empty.tsx", "flows/cre-9"],
    ["design-system/CRE-9b/Table.tsx", "design-system/CRE-9b"],
    ["flows/CRE-9/old/table.empty.tsx", "flows/CRE-9/old"],
    ["flows/CRE-9/table.tsx", "flows/CRE-9/table.tsx"],
    ["flows/CRE-9/Table.tsx", "flows/CRE-9/Table.tsx"],
    ["flows/CRE-9/RateForm.saving.tsx", "flows/CRE-9/RateForm.saving.tsx"],
    ["flows/CRE-9/rate_form.saving.tsx", "flows/CRE-9/rate_form.saving.tsx"],
    ["flows/CRE-9/table.empty.test.tsx", "flows/CRE-9/table.empty.test.tsx"],
    // vitest would run these as tests.
    ["flows/CRE-9/table.test.tsx", "flows/CRE-9/table.test.tsx"],
    ["flows/CRE-9/table.spec.tsx", "flows/CRE-9/table.spec.tsx"],
    ["design-system/CRE-9/data-table.test.tsx", "design-system/CRE-9/data-table.test.tsx"],
    ["design-system/CRE-9/data-table.tsx", "design-system/CRE-9/data-table.tsx"],
    ["flows/CRE-9/table.css", "flows/CRE-9/table.css"],
    ["flows/CRE-9/table.empty.ts", "flows/CRE-9/table.empty.ts"],
    ["flows/CRE-9/table.png", "flows/CRE-9/table.png"],
  ])("refuses `%s`", (path, found) => {
    expect(misplaced(designs(path))).toEqual([found]);
  });

  it("refuses a link, whatever it is named", () => {
    const folder = designs("README.md", "flows/CRE-9/");
    symlinkSync(join(folder, "README.md"), join(folder, "flows/CRE-9/table.empty.tsx"));
    expect(misplaced(folder)).toEqual(["flows/CRE-9/table.empty.tsx"]);
  });
});

describe("WEB-1: mockups are linted like the app", () => {
  it.each(["designs/flows/CRE-9/table.empty.tsx", "designs/design-system/CRE-9/DataTable.tsx"])(
    "%s may not use an inline style",
    async (path) => {
      const { ESLint }: EslintModule = createRequire(import.meta.url)("eslint");
      const linter = new ESLint({ cwd: root });
      expect(await linter.isPathIgnored(path)).toBe(false);
      const { rules } = await linter.calculateConfigForFile(path);
      expect(rules["react/forbid-dom-props"]).toEqual(["error", { forbid: ["style"] }]);
    }
  );
});

describe("WEB-2: mockup styles use the design tokens", () => {
  it.each(["designs/flows/CRE-9/table.module.css", "designs/design-system/CRE-9/DataTable.module.css"])(
    "%s may not write a colour or round a corner",
    async (path) => {
      const code = ".probe { color: #123456; border-radius: 4px; }";
      const { results } = await stylelint.lint({ code, codeFilename: join(root, path), cwd: root });
      expect(results.flatMap((result) => (result.ignored ? [] : result.warnings))).toHaveLength(2);
    }
  );
});
