import { expect, test } from "./guarded";
import { deckSettled } from "./workspace";

/**
 * A line emptied and left goes from the card. It went while the next press was
 * still down, so the words moved out from under it and the press did nothing
 * (found 2026-12-31, tracing `press_unanswered`). The rule, whatever was
 * emptied: one press on other words on the card opens those words, and only the
 * emptied line is gone. Only a real browser decides whether a press is a click.
 */
test.skip(({ isMobile }) => isMobile, "typing into a line with a mouse is the desktop deck");

const CASES: Array<[emptied: string, pressed: string]> = [
  ["1 onion, diced", "3 carrots, sliced"],
  ["Heat the oil.", "Cook the onion."],
  ["Heat the oil.", "Add the carrots."],
  ["Freezes well.", "Doubles easily."],
  ["Bean Soup", "1 onion, diced"],
  ["Cook the onion.", "2 tbsp olive oil"],
];

for (const [emptied, pressed] of CASES) {
  test(`emptying "${emptied}", then one press on "${pressed}", opens it`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.addInitScript(() => {
      if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
      const recipe = {
        title: "Bean Soup",
        note: "Freezes well.\nDoubles easily.",
        ingredients: ["2 tbsp olive oil", "1 onion, diced", "3 carrots, sliced"].map((raw) => ({ raw })),
        instructions: ["Heat the oil.", "Cook the onion.", "Add the carrots."].map((text, i) => ({ step: i + 1, text })),
      };
      const item = { id: "r1", method: "manual", source: "test", status: "ready", title: recipe.title, addedAt: 0, recipe };
      sessionStorage.setItem("recipeprinter:queue:v1", JSON.stringify([item]));
      sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids: ["r1"] }));
    });
    await page.goto("/print");
    await deckSettled(page);
    const card = page.locator(".recipe-page-slide.is-active .recipe-card").first();
    const field = page.locator("#recipe-page-deck :is([contenteditable='true'], textarea):focus");
    const words = () => field.evaluate((el) => (el as HTMLTextAreaElement).value ?? el.textContent);

    await card.getByText(emptied).filter({ visible: true }).first().click();
    await expect.poll(words).toBe(emptied);
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Delete");
    await expect.poll(words).toBe("");

    // One press, held as long as a finger holds a button.
    const box = (await card.getByText(pressed).filter({ visible: true }).first().boundingBox())!;
    await page.mouse.move(box.x + 12, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(80);
    await page.mouse.up();
    await expect(field.filter({ hasText: pressed })).toHaveCount(1, { timeout: 5_000 });

    await page.keyboard.press("Escape");
    await expect(card.getByText(emptied).filter({ visible: true })).toHaveCount(0);
    for (const kept of ["2 tbsp olive oil", ...CASES.flat()].filter((text) => text !== emptied)) {
      await expect(card.getByText(kept).filter({ visible: true }).first(), kept).toBeVisible();
    }
  });
}
