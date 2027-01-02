import { expect, test, type Locator, type Page } from "@playwright/test";
import { signInAsNewUser } from "../users";

/** The first family an element asks for, without the quotes. */
const firstFamily = (node: Element) => getComputedStyle(node).fontFamily.split(",")[0]?.replace(/"/g, "");

/** Family, weight and size, as the browser draws the element. */
const font = (node: Element) => {
  const { fontFamily, fontWeight, fontSize } = getComputedStyle(node);
  return `${fontFamily.split(",")[0]?.replace(/"/g, "")} ${fontWeight} ${fontSize}`;
};

const expectFont = async (controls: Locator, count: number, expected: string) => {
  await expect(controls).toHaveCount(count);
  for (const control of await controls.all()) expect(await control.evaluate(font)).toBe(expected);
};

/** Bebas Neue has one weight, so the browser fakes any other. Lists the text it would fake. */
const fauxBold = (page: Page) =>
  page.locator("body *").evaluateAll((nodes) =>
    nodes
      .filter((node) => Array.from(node.childNodes).some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim()))
      .filter((node) => {
        const { fontFamily, fontWeight } = getComputedStyle(node);
        return fontFamily.split(",")[0]?.replace(/"/g, "") === "Bebas Neue" && fontWeight !== "400";
      })
      .map((node) => node.textContent),
  );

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

// DESIGN.md: headlines and buttons are Bebas Neue at weight 400, and numbers and labels are Space Grotesk.
test("headings and controls use the design's fonts", async ({ page }) => {
  await signInAsNewUser(page);

  await expect(page.getByRole("heading", { name: "GASTOS DEL MES" })).toBeVisible();
  expect(await headingFonts(page)).toEqual({ count: 6, wrong: [] });

  const amounts = page.getByRole("region", { name: "Financial summary" }).getByText(/^(ARS|USD) /);
  await expect(amounts).toHaveCount(3);
  for (const amount of await amounts.all()) {
    expect(await amount.evaluate(firstFamily)).toBe("Space Grotesk");
  }
  expect(await fauxBold(page)).toEqual([]);

  await page.getByRole("button", { name: "Add item to Ingresos" }).click();
  const dialog = page.getByRole("dialog");
  await expectFont(dialog.getByRole("button", { name: /^(CANCEL|ADD ITEM)$/i }), 2, "Bebas Neue 400 18px");
  expect(await fauxBold(page)).toEqual([]);

  await page.goto("/config");
  await expect(page.getByRole("heading", { name: "PREFERENCIAS" })).toBeVisible();
  expect(await headingFonts(page)).toEqual({ count: 8, wrong: [] });

  // Buttons and table headers are drawn as designs/design-system/CRE-71 has them.
  const addRate = page.getByRole("button", { name: "+ AGREGAR TASA" });
  await expectFont(addRate, 1, "Bebas Neue 400 18px");
  await expectFont(page.locator("th").filter({ hasText: /^(Nombre|Valor)$/ }), 2, "Bebas Neue 400 13px");
  await addRate.click();
  await expectFont(page.getByRole("button", { name: /^(GUARDAR|CANCELAR)$/ }), 2, "Bebas Neue 400 18px");
  expect(await fauxBold(page)).toEqual([]);

  // Choices, currency data and labels are Space Grotesk.
  await page.getByLabel("Nombre de la tasa").fill("Dólar Tarjeta");
  await page.getByLabel("Valor de la tasa").fill("1950");
  await page.getByRole("button", { name: "GUARDAR" }).click();
  await expect(page.getByRole("cell", { name: "Dólar Tarjeta", exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "USD", exact: true }).click();
  await page.getByLabel("Seleccionar tasa de cambio USD a ARS").selectOption({ label: "Dólar Tarjeta (1950)" });

  const group = (name: string) => page.getByRole("group", { name }).getByRole("button");
  await expectFont(group("Moneda predeterminada"), 3, "Space Grotesk 700 12px");
  await expectFont(group("Posición del símbolo de moneda"), 2, "Space Grotesk 400 12px");
  await expectFont(group("Formato de fecha"), 3, "Space Grotesk 400 12px");
  await expectFont(page.getByText("Vista previa", { exact: true }), 2, "Space Grotesk 700 11px");
  expect(await fauxBold(page)).toEqual([]);

  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "About" })).toBeVisible();
  expect((await headingFonts(page)).wrong).toEqual([]);
});
