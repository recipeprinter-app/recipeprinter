import { expect, test } from "./guarded";
import reply from "./fixtures/cookpilot-reply.json";
import { pasteOnFrontDoor } from "./workspace";

/**
 * Print, pressed while the one recipe a free cook is printing is still being
 * read, says so. It used to sell them Pro: with nothing on the page yet Print
 * opened "Add more", which counted the recipe on its way as their one free one;
 * and in Change recipe the old recipe and its replacement counted as two
 * (session recordings, 2026-12-30). Printing one recipe is always free.
 *
 * /api/parse is held here, never reached: nothing is fetched and nothing billed.
 */
test("Print and Download never sell Pro while the recipe is still being read", async ({ page }) => {
  // Held until `answer`, whether or not the request has arrived by then.
  const hold = () => {
    let answer = () => {};
    return { until: new Promise<void>((done) => (answer = done)), answer: () => answer() };
  };
  let reading = hold();
  await page.route("**/api/parse", async (route) => {
    await reading.until;
    await route.fallback();
  });
  await page.addInitScript(() => {
    localStorage.setItem("recipeprinter:another-recipe-prompt-seen:v1", "1");
    window.print = () => {};
  });
  const print = page
    .locator(".recipe-print-topbar button, button.recipe-mobile-actions__print")
    .filter({ hasText: /^Print$/, visible: true });
  const card = page.locator("#recipe-page-deck .recipe-card").filter({ hasText: reply.recipe.title });
  async function pressBoth() {
    await expect(page.getByRole("status").filter({ hasText: /Getting/, visible: true }).first()).toBeVisible();
    await print.click();
    await expect(page.locator(".recipe-toast").first()).toBeVisible();
    await expect(page.getByRole("dialog").filter({ visible: true })).toHaveCount(0);
    await page.getByRole("button", { name: "More ways to print or download" }).filter({ visible: true }).click();
    await page.getByRole("menuitem", { name: /PDF/ }).or(page.getByRole("button", { name: /^PDF/ })).first().click();
    await expect(page.getByRole("dialog").filter({ visible: true })).toHaveCount(0);
  }

  await page.goto("/");
  await pasteOnFrontDoor(page, "https://www.wikipedia.org/recipes/lemon-herb-chicken");
  await pressBoth();
  reading.answer();
  await expect(card.first()).toBeVisible();

  reading = hold();
  await page.getByRole("button", { name: /Change recipe/ }).filter({ visible: true }).first().click();
  await page.getByRole("dialog").getByPlaceholder("Paste a recipe link").fill("https://www.wikipedia.org/recipes/another-chicken");
  await pressBoth();
  reading.answer();
  await expect(page.getByRole("dialog").filter({ visible: true })).toHaveCount(0);
});
