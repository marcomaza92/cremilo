import { expect, test } from "@playwright/test";
import { signInAsNewUser } from "../users";

test.beforeEach(async ({ page }) => {
  await signInAsNewUser(page);
});

test("a change in one settings section does not undo a change in the other", async ({ page }) => {
  await page.goto("/config");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const saved = () =>
    page.waitForResponse((response) => response.url().includes("/rest/v1/user_config") && response.request().method() === "POST");

  for (const name of ["MM/DD/YYYY", "USD"]) {
    const response = saved();
    await button(name).click();
    expect((await response).ok()).toBe(true);
  }

  await page.reload();
  await expect(button("MM/DD/YYYY")).toHaveAttribute("aria-pressed", "true");
  await expect(button("USD")).toHaveAttribute("aria-pressed", "true");
});
