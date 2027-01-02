// Screenshots each screen on staging and on the pull request's build, and fails where they differ.
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { SCREENS, type Screen } from "./screens";

const required = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Run \`pnpm qa:compare\`.`);
  return value;
};

/** Both are this machine's builds unless two deployed addresses were given. */
const deployed = !!process.env.QA_STAGING_URL;
const urls = {
  staging: process.env.QA_STAGING_URL ?? "http://localhost:3111",
  preview: process.env.QA_PREVIEW_URL ?? "http://localhost:3112",
};
const declared = new Set((JSON.parse(process.env.QA_DECLARED ?? "[]") as { screen: string }[]).map((change) => change.screen));

/** A throwaway user on the local database, or the owner's QA account on the deployed ones. */
async function account() {
  if (deployed) return { email: required("QA_EMAIL"), password: required("QA_PASSWORD") };
  const email = `qa-${randomUUID()}@cremilo.test`;
  const password = randomUUID();
  const db = createClient(required("E2E_SUPABASE_URL"), required("E2E_SUPABASE_ANON_KEY"), { auth: { persistSession: false } });
  const { error } = await db.auth.signUp({ email, password });
  if (error) throw new Error(`Could not create the test user: ${error.message}`);
  return { email, password };
}

async function signIn(page: Page, user: { email: string; password: string }, base: string) {
  try {
    await page.goto("/login");
    // Timeouts of their own, so a stuck step fails in here and not with the test's.
    await page.getByLabel("Email").fill(user.email, { timeout: 15_000 });
    await page.getByLabel("Password").fill(user.password, { timeout: 15_000 });
    await page.getByRole("button", { name: "Log in" }).click({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/dashboard$/);
  } catch (error) {
    if (!deployed) throw error;
    // Playwright's messages and page snapshots quote what was typed, and this password is a real one.
    await page.goto("about:blank").catch(() => undefined);
    throw new Error(`Could not sign the QA account in at ${base}`);
  }
}

/** Takes the picture until two in a row are the same, so a late render is not taken for a difference. */
async function steady(take: () => Promise<Buffer>) {
  let last = await take();
  for (let tries = 0; tries < 20; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const next = await take();
    if (next.equals(last)) return next;
    last = next;
  }
  throw new Error("the screen never stopped changing");
}

/** The whole screen and each of its parts, as one build draws them. A missing part is left out. */
async function shoot(browser: Browser, screen: Screen, base: string, width: number) {
  const context = await browser.newContext({ baseURL: base, viewport: { width, height: width === 320 ? 720 : 900 } });
  try {
    // Vercel's sign-in in front of previews. Sent to that address only, never on to the database.
    const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    if (deployed && bypass) {
      await context.route(`${new URL(base).origin}/**`, (route) =>
        route.continue({ headers: { ...route.request().headers(), "x-vercel-protection-bypass": bypass } }),
      );
    }
    const page = await context.newPage();
    let email = "";
    if (screen.signedIn) {
      const user = await account();
      email = user.email;
      await signIn(page, user, base);
    }
    // Nothing saves to a deployed app or its database from here, whatever a screen's steps do. The app's own forms post
    // to the app itself, so that is blocked too. Signing in is the one write, which is why this starts after it.
    if (deployed) {
      await context.route(
        (url) => url.origin === new URL(base).origin || url.pathname.startsWith("/rest/v1/"),
        (route) => (["GET", "HEAD", "OPTIONS"].includes(route.request().method()) ? route.fallback() : route.abort()),
      );
    }
    await page.goto(screen.path);
    await page.waitForLoadState("networkidle");
    expect(new URL(page.url()).pathname, "the screen stayed on its address").toBe(screen.path);
    await screen.steps?.(page);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
    await expect(page.getByText(/^(Cargando|Loading)/)).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);

    // Each local build has its own user, so their address is painted over.
    const mask = email ? [page.getByText(email), page.locator(`input[value="${email}"]`)] : [];
    const options = { animations: "disabled" as const, mask };
    const images: Record<string, Buffer> = { screen: await steady(() => page.screenshot({ ...options, fullPage: true })) };
    for (const [name, part] of Object.entries(screen.parts ?? {})) {
      if ((await part(page).count()) > 0) images[name] = await steady(() => part(page).screenshot(options));
    }
    // Last, because it changes the page: a dialog or a table that scrolls inside itself is cut off above, so lay
    // everything out in full on a tall window and shoot that too.
    await page.setViewportSize({ width, height: 3000 });
    await page.addStyleTag({ content: "*, *::before, *::after { overflow: visible !important; max-height: none !important; }" });
    images.unclipped = await steady(() => page.screenshot({ ...options, fullPage: true }));
    return images;
  } finally {
    await context.close();
  }
}

for (const screen of SCREENS) {
  for (const width of [320, 820, 1440]) {
    test(`${screen.id} at ${width}px`, async ({ browser }, testInfo) => {
      test.skip(deployed && !!screen.writes, "saves data, so not run against a deployed database");
      const changed = declared.has(screen.id);
      // A new screen is declared: staging does not have it to compare with.
      const staging = changed
        ? await shoot(browser, screen, urls.staging, width).catch(() => ({}) as Record<string, Buffer>)
        : await shoot(browser, screen, urls.staging, width);
      const preview = await shoot(browser, screen, urls.preview, width);

      if (changed) {
        const folder = testInfo.config.rootDir + "/../../reports/qa/declared";
        mkdirSync(folder, { recursive: true });
        for (const [side, images] of Object.entries({ staging, preview })) {
          for (const [part, body] of Object.entries(images)) {
            writeFileSync(`${folder}/${screen.id}-${part}-${width}-${side}.png`, body);
          }
        }
        return;
      }
      expect(Object.keys(preview).sort(), "the same parts are on both").toEqual(Object.keys(staging).sort());
      for (const [part, image] of Object.entries(preview)) {
        const before = staging[part] ?? Buffer.alloc(0);
        // The two files must be the same to the byte: an image comparer lets faint colour changes through.
        const same = image.equals(before);
        expect.soft(same, `${part} looks as on staging`).toBe(true);
        if (!same) {
          // Kept for whoever judges the failure, with the comparer's picture of where they differ.
          const name = `${screen.id}-${part}-${width}.png`;
          const baseline = testInfo.snapshotPath(name);
          mkdirSync(dirname(baseline), { recursive: true });
          writeFileSync(baseline, before);
          // The comparer writes no pictures for a difference it reads as smoothing, so both are always kept.
          writeFileSync(testInfo.outputPath(`preview-${name}`), image);
          writeFileSync(testInfo.outputPath(`staging-${name}`), before);
          expect.soft(image, `${part} differs here`).toMatchSnapshot(name, { maxDiffPixels: 0, threshold: 0 });
        }
      }
    });
  }
}
