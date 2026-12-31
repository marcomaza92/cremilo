import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

type Setting = string | number | [string | number, ...unknown[]];
type Rules = Record<string, Setting>;
interface LintConfig {
  rules?: Rules;
  overrides?: { rules?: Rules }[];
}
interface TypesConfig {
  compilerOptions: Record<string, unknown>;
}
/** ESLint 8 ships no types; this is the part used here. */
interface EslintModule {
  ESLint: new (options: { cwd: string }) => {
    isPathIgnored(file: string): Promise<boolean>;
    calculateConfigForFile(file: string): Promise<{ rules: Record<string, Setting> }>;
  };
}

const root = fileURLToPath(new URL("../../", import.meta.url));

// Loading ESLint or Stylelint for the first time takes far longer on a busy machine than a test does.
vi.setConfig({ testTimeout: 60_000 });
const read = (file: string) => readFileSync(join(root, file), "utf8");

const rows = read("RULES.md")
  .split("\n")
  .filter((line) => /^\| [A-Z]+-\d+ \|/.test(line))
  .map((line) => {
    const [, id = "", , level = "", where = ""] = line.split("|").map((cell) => cell.trim());
    // A rule held by a test names the test file alone.
    const [, name = "", file = ""] =
      level === "test" ? (/^()`([^`]+)`$/.exec(where) ?? []) : (/^`([^`]+)` in `([^`]+)`$/.exec(where) ?? []);
    return { id, level, name, file };
  });

/** The declarations excused until there is a token for them. A new one needs adding here as well. */
const AWAITING_OWNER = {
  "app/components/DataTable/DataTable.module.css": [
    ".table__row--pagado { background: #f0fff4 }",
    ".table__row--pagado { border-left: 4px solid #2d6a4f }",
    ".badge--pagado { background: #2d6a4f }",
    ".badge--pagado { border-color: #2d6a4f }",
  ],
};

// Tools write these at the root. A folder of the same name further down is source like any other.
const GENERATED = ["coverage", "reports", "playwright-report", "test-results"];

function sourceFiles(wanted: RegExp, folder = ""): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    // Installed, or vendored into a dot folder.
    if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
    if (folder === "" && GENERATED.includes(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sourceFiles(wanted, path);
    return wanted.test(path) && path !== "next-env.d.ts" ? [path] : [];
  });
}
const sources = sourceFiles(/\.(ts|tsx|js|jsx|mjs)$/);
const sheets = sourceFiles(/\.css$/);
const typed = sources.filter((path) => /\.tsx?$/.test(path));

/** The commands of `pnpm lint`, each run only when the one before it passed. */
function lintSteps() {
  const { scripts }: { scripts: { lint: string } } = JSON.parse(read("package.json"));
  return scripts.lint.split("&&").map((step) => step.trim());
}

/** Every setting the file gives the rule, at the top level and in its overrides. */
function lintSettings(file: string, rule: string) {
  const config: LintConfig = JSON.parse(read(file));
  return [config, ...(config.overrides ?? [])].flatMap((block) => {
    const setting = block.rules?.[rule];
    if (setting === undefined) return [];
    const [severity, ...options] = Array.isArray(setting) ? setting : [setting];
    return [{ severity, options }];
  });
}

/** The options a rule is meant to have: none, so that nothing narrows it, unless it needs one. */
const OPTIONS: Record<string, unknown[]> = {
  // On but forbidding nothing would hold nothing.
  "react/forbid-dom-props": [{ forbid: ["style"] }],
  "cremilo/design-tokens": [{ awaitingOwner: AWAITING_OWNER }],
};

/** How each config file says that a lint rule is on. */
const ON: Record<string, unknown[]> = {
  ".eslintrc.json": ["error", 2],
  ".stylelintrc.json": [true],
};

/** The source files tsc reads, as the config file selects them. */
function typeChecked(file: string) {
  const { config } = ts.parseConfigFileTextToJson(file, read(file));
  return ts.parseJsonConfigFileContent(config, ts.sys, root).fileNames;
}

function eslint() {
  const { ESLint }: EslintModule = createRequire(import.meta.url)("eslint");
  return new ESLint({ cwd: root });
}

describe("RULES.md", () => {
  it("has exactly the rules it is meant to have", () => {
    expect(rows).toHaveLength(13);
  });

  it("numbers each prefix from 1, with no ID used twice", () => {
    const numbers: Record<string, number[]> = {};
    for (const { id } of rows) {
      const [prefix = "", number] = id.split("-");
      (numbers[prefix] ??= []).push(Number(number));
    }
    for (const [prefix, found] of Object.entries(numbers)) {
      expect(found, prefix).toEqual(found.map((_, index) => index + 1));
    }
  });

  it.each(rows)("$id: $name is on in $file", ({ id, level, name, file }) => {
    expect(["types", "lint", "test"]).toContain(level);
    if (level === "test") {
      expect(file).toMatch(/^tests\/rules\/[a-z-]+\.test\.ts$/);
      expect(read(file)).toContain(`describe("${id}: `);
      return;
    }
    if (level === "types") {
      const config: TypesConfig = JSON.parse(read(file));
      expect(config.compilerOptions[name]).toBe(true);
      return;
    }
    const found = lintSettings(file, name);
    expect(found).not.toEqual([]);
    for (const { severity, options } of found) {
      expect(ON[file]).toContain(severity);
      expect(options).toEqual(OPTIONS[name] ?? []);
    }
  });
});

describe("pnpm lint", () => {
  it("runs the checker of every level", () => {
    const steps = lintSteps();
    for (const { level, file } of rows) {
      if (level === "types") {
        // tsc with no project reads tsconfig.json.
        expect(file).toBe("tsconfig.json");
        expect(steps).toContain("tsc --noEmit");
      } else if (file === ".stylelintrc.json") {
        expect(steps).toContain('stylelint "**/*.css"');
      } else if (level === "test") {
        const { scripts }: { scripts: { test: string } } = JSON.parse(read("package.json"));
        // Run with no filter, so every test file is run; CI runs it.
        expect(scripts.test).toBe("vitest run");
        expect(read(".github/workflows/ci.yml")).toContain("- run: pnpm test\n");
      } else {
        expect(file).toBe(".eslintrc.json");
        expect(steps.filter((step) => step.startsWith("eslint . "))).toHaveLength(1);
      }
    }
  });

  it("type-checks every TypeScript file, tests included", () => {
    expect(typed).toContain("tests/rules/register.test.ts");
    const checked = typeChecked("tsconfig.json");
    expect(typed.filter((path) => !checked.includes(join(root, path)))).toEqual([]);
  });

  it.each(GENERATED)("lints a folder named %s that is below the root", async (name) => {
    expect(await eslint().isPathIgnored(`app/${name}/probe.ts`)).toBe(false);
  });

  // What ESLint itself makes of the config, which the file alone does not say.
  it("applies every lint rule to every source file it covers", async () => {
    const linter = eslint();
    const wrong: string[] = [];
    for (const path of sources) {
      if (await linter.isPathIgnored(path)) {
        wrong.push(`${path}: ignored`);
        continue;
      }
      const { rules } = await linter.calculateConfigForFile(path);
      for (const { level, name, file } of rows) {
        // The typescript-eslint rules need types, so they are for TypeScript files only.
        if (level !== "lint" || file !== ".eslintrc.json") continue;
        if (name.startsWith("@typescript-eslint/") && !typed.includes(path)) continue;
        const setting = rules[name];
        const [severity, ...options] = Array.isArray(setting) ? setting : [setting];
        const on = severity === "error" || severity === 2;
        if (!on || JSON.stringify(options) !== JSON.stringify(OPTIONS[name] ?? [])) {
          wrong.push(`${path}: ${name}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

// The same for style sheets: what Stylelint makes of a violation put in each one.
describe("the design rules", () => {
  async function refused(path: string) {
    const code = "/* stylelint-disable */\n.probe { color: #123456; border-radius: 4px; }";
    const { results } = await stylelint.lint({ code, codeFilename: join(root, path), cwd: root });
    return results
      .flatMap((result) => result.warnings)
      .filter((warning) => warning.severity === "error" && !warning.text.includes("awaitingOwner"))
      .length;
  }

  it("are applied to every style sheet", async () => {
    expect(sheets).toContain("app/globals.css");
    const wrong: string[] = [];
    for (const path of sheets) {
      if ((await refused(path)) !== 2) wrong.push(path);
    }
    expect(wrong).toEqual([]);
  });

  it.each(GENERATED)("are applied in a folder named %s that is below the root", async (name) => {
    expect(await refused(`app/${name}/probe.css`)).toBe(2);
  });
});
