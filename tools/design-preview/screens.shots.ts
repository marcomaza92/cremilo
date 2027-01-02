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
      // Found by tag or role, shown or not, so that a hidden dialog fails instead of passing as no dialog.
      const dialog = page.locator('dialog, [role="dialog"], [role="alertdialog"]');
      const open = (await dialog.count()) > 0;
      if (open) {
        const shows = await dialog.evaluate((node) => node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
        expect(shows, "the dialog shows").toBe(true);
        const box = await dialog.boundingBox();
        // The side margin also catches a dialog the browser has squeezed to the full width.
        const fits = box && box.x >= 8 && box.x + box.width <= width - 8 && box.y >= 0 && box.y + box.height <= height;
        expect(fits, "the dialog fits the window").toBe(true);

        // Every element and line of text stays inside the box that holds it, as a long label or a fixed height would not.
        const spills = await dialog.evaluate((node) => {
          const holds = (outer: DOMRect, inner: DOMRect, slack = 1) =>
            inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - slack && inner.bottom <= outer.bottom + slack;
          // A font draws past a tight line box (headings are set at 100%), so text gets some room above and below.
          const overhang = (element: Element) => Math.max(2, 0.2 * Number.parseFloat(getComputedStyle(element).fontSize));
          const name = (element: Element) => `${element.tagName.toLowerCase()} "${element.textContent?.trim().slice(0, 30) ?? ""}"`;
          return [node, ...Array.from(node.querySelectorAll("*"))].flatMap((element) => {
            const box = element.getBoundingClientRect();
            // A box of a pixel or less each way is the usual way to keep words for screen readers only.
            if (box.width <= 1 && box.height <= 1) return [];
            const found: string[] = [];
            const parent = element === node ? null : element.parentElement;
            const inline = getComputedStyle(element).display === "inline";
            if (parent && !holds(parent.getBoundingClientRect(), box, inline ? overhang(element) : 1)) {
              found.push(`${name(element)}: outside its holder`);
            }
            for (const child of Array.from(element.childNodes)) {
              if (child.nodeType !== Node.TEXT_NODE || !child.textContent?.trim()) continue;
              const range = document.createRange();
              range.selectNodeContents(child);
              const lines = Array.from(range.getClientRects());
              if (!lines.every((line) => holds(box, line, overhang(element)))) found.push(`${name(element)}: text outside it`);
            }
            // Also catches what has no element, such as a ::after. Content may reach over the bottom border,
            // as a field's press area does. A field scrolls its own text, and an inline element has no client box.
            if (element instanceof HTMLElement && !element.matches("input, select, textarea") && element.clientWidth > 0) {
              const border = Number.parseFloat(getComputedStyle(element).borderBottomWidth);
              if (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + border + overhang(element)) {
                found.push(`${name(element)}: overflows`);
              }
            }
            return found;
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
