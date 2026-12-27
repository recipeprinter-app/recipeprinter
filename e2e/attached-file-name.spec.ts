import { expect, test } from "./guarded";

/**
 * A file attached without a picture of itself (a PDF, or an iPhone HEIC photo
 * in Chrome) shows its name, and the name stays inside its box.
 *
 * It was printed at full length in a box with no width of its own, so a long
 * name ran off a phone and sat underneath the button that removes the file
 * (Amelia's screenshot, 2026-12-27). A file starts being read as soon as it is
 * chosen, so the page it opens is held back here to keep the file on show.
 */

const LONG = "screencapture-recipeprinter-homemade-cookbook-gift-2026-12-19-19_41_11";

test("an attached file's name never runs under its remove button or out of its box", async ({ context }) => {
  for (const file of [
    { name: `${LONG}.pdf`, mimeType: "application/pdf" },
    // Not a real photo, so no browser can draw it.
    { name: `${LONG}.heic`, mimeType: "image/heic" },
    { name: "soup.pdf", mimeType: "application/pdf" },
  ]) {
    const page = await context.newPage();
    await page.route(/\/print(-cards)?(\?|$)/, () => {});
    await page.goto("/print-recipe-from-photo");
    const importer = page.locator(".rp-import-panel");
    const remove = importer.getByRole("button", { name: `Remove ${file.name}` });
    // Chosen again until the page has loaded enough to take it.
    await expect(async () => {
      await importer
        .locator('input[type="file"]')
        .setInputFiles({ ...file, buffer: Buffer.from("not drawable") }, { timeout: 1_000 });
      await expect(remove).toBeVisible({ timeout: 1_000 });
    }).toPass();
    const name = importer.getByText(file.name, { exact: true });

    for (const width of [320, 375, 1280]) {
      const label = `${file.name.slice(-12)} at ${width}px`;
      await page.setViewportSize({ width, height: 800 });
      await expect(name, label).toBeVisible();

      const text = (await name.boundingBox())!;
      const button = (await remove.boundingBox())!;
      const panel = (await importer.boundingBox())!;
      const apart =
        text.x + text.width <= button.x || text.y >= button.y + button.height || button.y >= text.y + text.height;
      expect(apart, `${label}: name clear of the remove button`).toBe(true);
      expect(panel.x + panel.width, `${label}: the name doesn't stretch the page`).toBeLessThanOrEqual(width);
      for (const box of [text, button]) {
        expect(box.x, label).toBeGreaterThanOrEqual(panel.x);
        expect(box.x + box.width, label).toBeLessThanOrEqual(panel.x + panel.width);
      }
      // Cut short with an ellipsis, not spilling past its own box.
      expect(await name.evaluate((el) => getComputedStyle(el).overflow), label).toBe("hidden");
    }
    await page.close();
  }
});
