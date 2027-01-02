import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import vitest from "../../vitest.config";

const at = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const read = (path: string) => readFileSync(at(path), "utf8");

describe("APP-4: the mutation floor is 80 or more, gives the same answer on any machine, and CI runs it", () => {
  const stryker: { thresholds: { break: number }; timeoutMS?: number; incremental?: boolean } = JSON.parse(
    read("stryker.config.json"),
  );

  it("breaks the run below 80", () => {
    expect(stryker.thresholds.break).toBeGreaterThanOrEqual(80);
  });

  // A timed-out mutant counts as caught, whether Stryker or Vitest times it out, so a short timeout of either
  // kind lets a slow machine pass the floor.
  it("waits long enough that a slow machine catches nothing by timing out", () => {
    expect(stryker.timeoutMS).toBeGreaterThanOrEqual(60_000);
    expect(vitest.test?.testTimeout).toBeGreaterThanOrEqual(60_000);
    expect(vitest.test?.hookTimeout).toBeGreaterThanOrEqual(60_000);
  });

  // Nothing else may configure the run: no unlisted setting, no second config file, no flag.
  it("has no other way to configure the run", () => {
    const settings = ["incremental", "mutate", "plugins", "reporters", "testRunner", "thresholds", "timeoutMS"];
    expect(Object.keys(stryker).sort()).toEqual(settings);
    // A result kept from an earlier run is not a result of this one.
    expect(stryker.incremental).toBe(false);
    const configs = /^(\.?stryker\.conf(ig)?|vite\.config|vitest\.(config|workspace))\./;
    expect(readdirSync(at(".")).filter((name) => configs.test(name)).sort()).toEqual([
      "stryker.config.json",
      "vitest.config.ts",
    ]);
    const { scripts }: { scripts: { mutation?: string; premutation?: string } } = JSON.parse(read("package.json"));
    expect([scripts.mutation, scripts.premutation]).toEqual(["stryker run", undefined]);
  });

  it("is run by CI unconditionally", () => {
    const job = /^ {2}mutation:\n((?: {4}.*\n|\n)+)/m.exec(read(".github/workflows/ci.yml"))?.[1] ?? "";
    expect(job).toMatch(/^\s+- run: pnpm mutation$/m);
    expect(job).not.toMatch(/\bif:|continue-on-error/);
  });
});
