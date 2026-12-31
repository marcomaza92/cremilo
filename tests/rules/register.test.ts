import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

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
const read = (file: string) => readFileSync(join(root, file), "utf8");

const rows = read("RULES.md")
  .split("\n")
  .filter((line) => /^\| [A-Z]+-\d+ \|/.test(line))
  .map((line) => {
    const [, id = "", , level = "", where = ""] = line.split("|").map((cell) => cell.trim());
    const [, name = "", file = ""] = /^`([^`]+)` in `([^`]+)`$/.exec(where) ?? [];
    return { id, level, name, file };
  });

// Tools write these at the root. A folder of the same name further down is source like any other.
const GENERATED = ["coverage", "reports", "playwright-report", "test-results"];

function sourceFiles(folder = ""): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    // Installed, or vendored into a dot folder.
    if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
    if (folder === "" && GENERATED.includes(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|js|jsx)$/.test(path) && path !== "next-env.d.ts" ? [path] : [];
  });
}
const sources = sourceFiles();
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
    expect(rows).toHaveLength(10);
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

  it.each(rows)("$id: $name is on in $file", ({ level, name, file }) => {
    expect(["types", "lint"]).toContain(level);
    if (level === "types") {
      const config: TypesConfig = JSON.parse(read(file));
      expect(config.compilerOptions[name]).toBe(true);
      return;
    }
    const found = lintSettings(file, name);
    expect(found).not.toEqual([]);
    for (const { severity, options } of found) {
      expect(["error", 2]).toContain(severity);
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
      } else {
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
      for (const { level, name } of rows) {
        // The typescript-eslint rules need types, so they are for TypeScript files only.
        if (level !== "lint" || (name.startsWith("@typescript-eslint/") && !typed.includes(path))) continue;
        const setting = rules[name];
        const [severity, ...options] = Array.isArray(setting) ? setting : [setting];
        const on = severity === "error" || severity === 2;
        if (!on || JSON.stringify(options) !== JSON.stringify(OPTIONS[name] ?? [])) {
          wrong.push(`${path}: ${name}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  }, 30_000);
});
