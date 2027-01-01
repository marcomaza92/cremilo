import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3200";

export default defineConfig({
  testDir: ".",
  testMatch: "screens.shots.ts",
  outputDir: "../../test-results/designs",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 2,
  reporter: "list",
  use: { baseURL },
  webServer: {
    command: "pnpm exec vite --config tools/design-preview/vite.config.ts",
    cwd: "../..",
    url: `${baseURL}/tools/design-preview/index.html`,
    reuseExistingServer: false,
  },
});
