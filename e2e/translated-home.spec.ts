import { expect, test } from "./guarded";

/**
 * A browser's translator swaps the page's words for longer ones. The home
 * page's three photo-card titles could not wrap, so in German one ran under
 * the next (Amelia's screenshot, 2026-12-27). A title wraps when it has to,
 * and the English ones still each take one line.
 */

const GERMAN = [
  "Weniger scrollen, mehr kochen",
  "Rezepte, die sich wie Ihre eigenen anfühlen",
  "All deine Lieblingsbücher in einem Buch",
];

test("the photo-card titles take one line in English and wrap when translated", async ({ page }) => {
  await page.goto("/");
  const titles = page.getByRole("list", { name: "What RecipePrinter does" }).getByRole("heading");
  await expect(titles).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  const measure = () =>
    titles.evaluateAll((headings) =>
      headings.map((heading) => ({
        lines: Math.round(heading.getBoundingClientRect().height / parseFloat(getComputedStyle(heading).lineHeight)),
        spill: heading.scrollWidth - heading.clientWidth,
      })),
    );
  const widths = [320, 390, 768, 820, 1024, 1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const { lines, spill } of await measure()) {
      expect(lines, `English at ${width}px`).toBe(1);
      expect(spill, `English at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
  await titles.evaluateAll((headings, words) => headings.forEach((h, i) => (h.textContent = words[i]!)), GERMAN);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const { spill } of await measure()) expect(spill, `German at ${width}px`).toBeLessThanOrEqual(0);
  }
});
