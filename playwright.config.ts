import { defineConfig, devices } from "@playwright/test";
import { localSupabase } from "./utils/e2e/localSupabase";

// Browser tests only ever run against the Supabase started on this machine.
// Read once: worker processes inherit what the main process found.
if (process.env.TEST_WORKER_INDEX === undefined) {
  const found = localSupabase();
  process.env.E2E_SUPABASE_URL = found.url;
  process.env.E2E_SUPABASE_ANON_KEY = found.anonKey;
}
const url = process.env.E2E_SUPABASE_URL!;
const anonKey = process.env.E2E_SUPABASE_ANON_KEY!;

// Not 3000: a dev server left running there may be pointed at production.
const baseURL = "http://localhost:3100";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // More than this and pages take longer than the timeouts on a laptop.
  workers: process.env.CI ? 1 : 2,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: {
    // Built here because Next writes the Supabase address into the browser bundle.
    command: "pnpm build && pnpm exec next start -p 3100",
    url: `${baseURL}/login`,
    env: { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey },
    reuseExistingServer: false,
    timeout: 240_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
