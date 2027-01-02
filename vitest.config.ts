import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // tsconfig keeps JSX for Next to compile, so the tests need their own transform.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    // A test that times out counts a mutant as caught, so the timeouts are long (APP-4 in RULES.md).
    testTimeout: 60_000,
    hookTimeout: 60_000,
    exclude: ["tests/e2e/**", "node_modules/**", ".stryker-tmp/**"],
  },
});
