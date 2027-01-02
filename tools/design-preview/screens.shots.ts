// Screenshots every mockup at the three widths, into reports/designs/.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const root = join(__dirname, "../..");
const flows = join(root, "designs/flows");
const screens = readdirSync(flows).flatMap((ticket) =>
  readdirSync(join(flows, ticket))
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => `${ticket}/${file.slice(0, -".tsx".length)}`),
);

for (const screen of screens) {
  for (const width of [320, 820, 1440]) {
    test(`${screen} at ${width}px`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
      page.on("pageerror", (error) => errors.push(error.message));
      const height = width === 320 ? 720 : 900;
      await page.setViewportSize({ width, height });
      await page.goto(`/tools/design-preview/index.html?screen=${screen}`);
      await page.locator("body[data-ready]").waitFor();
      const fonts = await page.evaluate(async () => {
        await document.fonts.ready;
        const loaded: string[] = [];
        document.fonts.forEach((face) => { if (face.status === "loaded") loaded.push(face.family.replace(/"/g, "")); });
        return loaded;
      });
      expect(errors).toEqual([]);
      expect(fonts).toEqual(expect.arrayContaining(["Bebas Neue", "Space Grotesk"]));
      expect(await page.evaluate(() => document.documentElement.scrollWidth), "no sideways scrolling").toBeLessThanOrEqual(width);

      // DESIGN.md rubric 9: nothing to press or type in is under 48px either way.
      const small = await page.locator("button, input, select, textarea, a[href]").evaluateAll((controls) =>
        controls.flatMap((control) => {
          const { width: w, height: h } = control.getBoundingClientRect();
          const name = control.getAttribute("aria-label") ?? (control.textContent?.trim() || control.tagName);
          return w > 0 && (w < 48 || h < 48) ? [`${name}: ${Math.round(w)}x${Math.round(h)}`] : [];
        }),
      );
      expect(small, "controls under 48px").toEqual([]);

      // A dialog covers the window; anything else is shot at its full length.
      // Found by attribute, so that a hidden dialog fails the fit check instead of passing as no dialog.
      const dialog = page.locator('[role="dialog"]');
      const open = (await dialog.count()) > 0;
      if (open) {
        await expect(dialog, "the dialog shows").toBeVisible();
        const box = await dialog.boundingBox();
        // The side margin also catches a dialog the browser has squeezed to the full width.
        const fits = box && box.x >= 8 && box.x + box.width <= width - 8 && box.y >= 0 && box.y + box.height <= height;
        expect(fits, "the dialog fits the window").toBe(true);

        // Nothing reaches past the dialog, or past its own box, as a long label or a fixed height would.
        const spills = await dialog.evaluate((node) => {
          const edge = node.getBoundingClientRect();
          return [node, ...Array.from(node.querySelectorAll<HTMLElement>("*"))].flatMap((element) => {
            const box = element.getBoundingClientRect();
            const outside =
              box.width > 0 &&
              (box.left < edge.left - 1 || box.right > edge.right + 1 || box.top < edge.top - 1 || box.bottom > edge.bottom + 1);
            // A field scrolls its own text, and an inline element or a drawing has no box of its own to overflow.
            const measured = element instanceof HTMLElement && !element.matches("input, select, textarea") && element.clientWidth > 0;
            // Content may reach over the box's own border, as a field's press area does, and no further.
            const style = getComputedStyle(element);
            const overflows =
              measured &&
              (element.scrollWidth > element.clientWidth + Number.parseFloat(style.borderRightWidth) + 1 ||
                element.scrollHeight > element.clientHeight + Number.parseFloat(style.borderBottomWidth) + 1);
            const name = `${element.tagName.toLowerCase()} "${element.textContent?.trim().slice(0, 30) ?? ""}"`;
            return outside || overflows ? [`${name}: ${outside ? "outside the dialog" : "overflows its box"}`] : [];
          });
        });
        expect(spills, "content spilling out").toEqual([]);
      } else if (width === 320) {
        await page.setViewportSize({ width, height: 200 });
      }
      await page.screenshot({ path: join(root, "reports/designs", `${screen}.${width}.png`), fullPage: !open });
    });
  }
}
