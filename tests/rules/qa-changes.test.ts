import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SCREENS } from "../../tools/qa/screens";

const root = fileURLToPath(new URL("../../", import.meta.url));
const changes = JSON.parse(readFileSync(join(root, "tools/qa/changes.json"), "utf8")) as Record<string, string>[];

describe("APP-4: a declared screen change names a design mockup and a screen the comparison opens", () => {
  it("lists the declarations in an array", () => {
    expect(Array.isArray(changes)).toBe(true);
  });

  it("names every screen once, in lower case and dashes", () => {
    const ids = SCREENS.map((screen) => screen.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("holds each declaration to a known screen, an existing mockup and a ticket", () => {
    for (const change of changes) {
      expect(Object.keys(change).sort()).toEqual(["design", "screen", "ticket"]);
      expect(SCREENS.map((screen) => screen.id)).toContain(change.screen);
      expect(change.design).toMatch(/^CRE-\d+\/[a-z-]+\.[a-z-]+$/);
      expect(existsSync(join(root, `designs/flows/${change.design}.tsx`)), change.design).toBe(true);
      expect(change.ticket).toMatch(/^CRE-\d+$/);
    }
  });
});
