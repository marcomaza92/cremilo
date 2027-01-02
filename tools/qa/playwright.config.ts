import { defineConfig } from "@playwright/test";
import { localSupabase } from "../../utils/e2e/localSupabase";

const deployed = !!process.env.QA_STAGING_URL;
// A failed test would otherwise write the page to error-context.md, typed password and all.
if (deployed) process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";
// Read once: worker processes inherit what the main process found.
if (!deployed && process.env.TEST_WORKER_INDEX === undefined) {
  const found = localSupabase();
  process.env.E2E_SUPABASE_URL = found.url;
  process.env.E2E_SUPABASE_ANON_KEY = found.anonKey;
}

/** One build, started from its own checkout and pointed at the local database. */
const build = (cwd: string, port: number) => ({
  command: `pnpm build && pnpm exec next start -p ${port}`,
  cwd,
  url: `http://localhost:${port}/login`,
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.E2E_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.E2E_SUPABASE_ANON_KEY ?? "",
  },
  reuseExistingServer: false,
  timeout: 300_000,
});

const baseDir = process.env.QA_BASE_DIR;
if (!deployed && !baseDir) throw new Error("QA_BASE_DIR is not set. Run `pnpm qa:compare`.");

export default defineConfig({
  testDir: ".",
  testMatch: "compare.shots.ts",
  outputDir: "../../reports/qa/differences",
  snapshotPathTemplate: "{testDir}/../../reports/qa/staging/{arg}{ext}",
  // Staging's images are written by the run itself; nothing else may write or accept one.
  updateSnapshots: "none",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  // The HTML report records each step with what was typed, so a deployed account's password stays out of it.
  reporter: deployed ? [["list"]] : [["list"], ["html", { open: "never", outputFolder: "../../reports/qa/report" }]],
  // No traces: they would hold the deployed account's password and the bypass secret.
  use: { trace: "off" },
  ...(!deployed && baseDir ? { webServer: [build(baseDir, 3111), build("../..", 3112)] } : {}),
});
