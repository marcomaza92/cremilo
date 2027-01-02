import { expect, test, type Page } from "@playwright/test";
import { signInAsNewUser } from "../users";

/** The first family an element asks for, without the quotes. */
const firstFamily = (node: Element) => getComputedStyle(node).fontFamily.split(",")[0]?.replace(/"/g, "");

const headingFonts = async (page: Page) => {
  const fonts = await page.getByRole("heading").evaluateAll((nodes) =>
    nodes.map((node) => ({
      heading: node.textContent,
      family: getComputedStyle(node).fontFamily.split(",")[0]?.replace(/"/g, ""),
      weight: getComputedStyle(node).fontWeight,
    })),
  );
  return { count: fonts.length, wrong: fonts.filter((font) => font.family !== "Bebas Neue" || font.weight !== "400") };
};

// DESIGN.md: headlines are Bebas Neue at weight 400, and numbers are Space Grotesk.
test("headings are in Bebas Neue and summary amounts in Space Grotesk", async ({ page }) => {
  await signInAsNewUser(page);

  await expect(page.getByRole("heading", { name: "GASTOS DEL MES" })).toBeVisible();
  expect(await headingFonts(page)).toEqual({ count: 6, wrong: [] });

  const amounts = page.getByRole("region", { name: "Financial summary" }).getByText(/^(ARS|USD) /);
  await expect(amounts).toHaveCount(3);
  for (const amount of await amounts.all()) {
    expect(await amount.evaluate(firstFamily)).toBe("Space Grotesk");
  }

  await page.goto("/config");
  await expect(page.getByRole("heading", { name: "PREFERENCIAS" })).toBeVisible();
  expect(await headingFonts(page)).toEqual({ count: 8, wrong: [] });

  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "About" })).toBeVisible();
  expect((await headingFonts(page)).wrong).toEqual([]);
});
