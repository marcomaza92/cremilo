import { expect, test } from "vitest";

// Deliberately failing. Proves that CI runs the unit tests; never merge.
test("CI runs the unit tests", () => {
  expect(1).toBe(2);
});
