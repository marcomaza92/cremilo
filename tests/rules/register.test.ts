import { readFileSync } from "node:fs";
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

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");

const rows = read("RULES.md")
  .split("\n")
  .filter((line) => /^\| [A-Z]+-\d+ \|/.test(line))
  .map((line) => {
    const [, id = "", , level = "", where = ""] = line.split("|").map((cell) => cell.trim());
    const [, name = "", file = ""] = /^`([^`]+)` in `([^`]+)`$/.exec(where) ?? [];
    return { id, level, name, file };
  });

/** Every setting the file gives the rule, at the top level and in its overrides. */
function lintSettings(file: string, rule: string) {
  const config: LintConfig = JSON.parse(read(file));
  return [config, ...(config.overrides ?? [])].flatMap((block) => {
    const setting = block.rules?.[rule];
    if (setting === undefined) return [];
    const [severity, options] = Array.isArray(setting) ? setting : [setting];
    return [{ severity, options }];
  });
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
    for (const { severity } of found) expect(["error", 2]).toContain(severity);
    // On but forbidding nothing would hold nothing.
    if (name === "react/forbid-dom-props") {
      for (const { options } of found) expect(options).toMatchObject({ forbid: ["style"] });
    }
  });
});
