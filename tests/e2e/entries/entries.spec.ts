import { expect, test, type Page } from "@playwright/test";
import { signInAsNewUser } from "../users";

test.beforeEach(async ({ page }) => {
  await signInAsNewUser(page);
});

const ingresos = (page: Page) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: "INGRESOS" }) });
const row = (page: Page, name: string) => ingresos(page).getByRole("row").filter({ hasText: name });

async function fillNewEntry(page: Page, name: string) {
  await ingresos(page).getByRole("button", { name: /add item/i }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel(/Real value/).fill("100");
  await dialog.getByLabel("Due Date").fill("2027-01-15");
  await dialog.getByLabel("Payment Method").selectOption("Transferencia");
  await dialog.getByRole("button", { name: "ADD ITEM" }).click();
}

async function addEntry(page: Page, name: string) {
  await fillNewEntry(page, name);
  await expect(row(page, name)).toBeVisible();
}

async function choose(page: Page, name: string, action: "Edit" | "Delete") {
  await row(page, name).getByRole("button", { name: "Row actions" }).click();
  await page.getByRole("menuitem", { name: action }).click();
}

/** Lets reads through and drops every write, as a lost connection would. */
async function blockWrites(page: Page) {
  await page.route("**/rest/v1/transactions**", (route) =>
    route.request().method() === "GET" ? route.continue() : route.abort()
  );
}

test("BUS-11: the chosen payment method is still there after a reload", async ({ page }) => {
  await addEntry(page, "Sueldo");
  await page.reload();
  await choose(page, "Sueldo", "Edit");
  await expect(page.getByRole("dialog").getByLabel("Payment Method")).toHaveValue("Transferencia");
});

test("an edit and a delete survive a reload", async ({ page }) => {
  await addEntry(page, "Sueldo");
  // Stays put: once it shows after a reload, the stored entries have been read.
  await addEntry(page, "Aguinaldo");

  await choose(page, "Sueldo", "Edit");
  await page.getByRole("dialog").getByLabel(/Real value/).fill("250");
  await page.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await expect(row(page, "Sueldo")).toContainText("250");

  await choose(page, "Sueldo", "Delete");
  await expect(row(page, "Sueldo")).toHaveCount(0);
  await page.reload();
  // An empty table also shows before anything is read, so wait for the other entry first.
  await expect(row(page, "Aguinaldo")).toBeVisible();
  await expect(row(page, "Sueldo")).toHaveCount(0);
});

test("BUS-16: a failed add says so and keeps what was typed", async ({ page }) => {
  await blockWrites(page);
  await fillNewEntry(page, "Sueldo");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText('Could not save "Sueldo"');
  await expect(dialog.getByLabel("Name")).toHaveValue("Sueldo");
  await expect(row(page, "Sueldo")).toHaveCount(0);
});

test("BUS-16: a failed edit says so and keeps the old amount", async ({ page }) => {
  await addEntry(page, "Sueldo");
  await blockWrites(page);
  await choose(page, "Sueldo", "Edit");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Real value/).fill("250");
  await dialog.getByRole("button", { name: "SAVE CHANGES" }).click();
  await expect(dialog.getByRole("alert")).toContainText('Could not save "Sueldo"');
  await page.reload();
  await expect(row(page, "Sueldo")).toContainText("100");
});

test("BUS-16: a failed delete says so and keeps the entry", async ({ page }) => {
  await addEntry(page, "Sueldo");
  await blockWrites(page);
  await choose(page, "Sueldo", "Delete");
  // Next's route announcer is also an alert, so match on the text.
  await expect(page.getByRole("alert").filter({ hasText: 'Could not delete "Sueldo"' })).toBeVisible();
  await expect(row(page, "Sueldo")).toBeVisible();
});
