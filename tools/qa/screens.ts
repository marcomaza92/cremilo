// What `pnpm qa:compare` opens on both builds. A new screen or state of the app gets an entry here.
import { expect, type Locator, type Page } from "@playwright/test";

export interface Screen {
  /** Names its images and its entry in app/qa-changes.json: lower case and dashes. */
  id: string;
  path: string;
  signedIn: boolean;
  /** Brings the loaded page to the state. */
  steps?: (page: Page) => Promise<void>;
  /** The steps save something, so they run only on throwaway databases. */
  writes?: boolean;
  /** Compared on their own as well as with the whole screen. */
  parts?: Record<string, (page: Page) => Locator>;
}

const section = (page: Page, title: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: title }) });

const sidebar = (page: Page) => page.getByRole("complementary");

async function openNewEntry(page: Page) {
  await section(page, "INGRESOS").getByRole("button", { name: /add item/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

async function addEntry(page: Page) {
  await openNewEntry(page);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Sueldo");
  await dialog.getByLabel(/Real value/).fill("100");
  await dialog.getByLabel("Due Date").fill("2027-01-15");
  await dialog.getByLabel("Payment Method").selectOption("Transferencia");
  await dialog.getByRole("button", { name: "ADD ITEM" }).click();
  await expect(section(page, "INGRESOS").getByRole("row").filter({ hasText: "Sueldo" })).toBeVisible();
}

async function openRateForm(page: Page) {
  await page.getByRole("button", { name: "+ AGREGAR TASA" }).click();
  await expect(page.getByLabel("Nombre de la tasa")).toBeVisible();
  // The app tries to focus the field on a timer that can fire before it exists, so focus it here on both builds.
  await page.getByLabel("Nombre de la tasa").focus();
}

async function addRate(page: Page) {
  await openRateForm(page);
  // A name no new account starts with.
  await page.getByLabel("Nombre de la tasa").fill("BRL");
  await page.getByLabel("Valor de la tasa").fill("10");
  await page.getByRole("button", { name: "GUARDAR" }).click();
  await expect(page.getByRole("row").filter({ hasText: "BRL" })).toBeVisible();
}

const dashboardParts = {
  sidebar,
  ingresos: (page: Page) => section(page, "INGRESOS"),
};

const configParts = {
  sidebar,
  rates: (page: Page) => page.locator("#config-section-rates"),
  format: (page: Page) => page.locator("#config-section-format"),
  "global-currency": (page: Page) => page.locator("#config-section-global-currency"),
};

export const SCREENS: Screen[] = [
  // Every page but these two redirects a signed-out visitor to /login.
  { id: "login", path: "/login", signedIn: false },
  { id: "register", path: "/register", signedIn: false },
  { id: "home", path: "/", signedIn: true },
  { id: "about", path: "/about", signedIn: true },
  { id: "profile", path: "/profile", signedIn: true },
  { id: "dashboard", path: "/dashboard", signedIn: true, parts: dashboardParts },
  { id: "dashboard-new-entry", path: "/dashboard", signedIn: true, steps: openNewEntry },
  { id: "dashboard-entry-added", path: "/dashboard", signedIn: true, steps: addEntry, writes: true, parts: dashboardParts },
  { id: "config", path: "/config", signedIn: true, parts: configParts },
  { id: "config-rate-form", path: "/config", signedIn: true, steps: openRateForm, parts: configParts },
  { id: "config-rate-added", path: "/config", signedIn: true, steps: addRate, writes: true, parts: configParts },
];
