import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { deckSettled, openBooksAreBought } from "./workspace";

/**
 * Words on the page facing the one being edited took two presses to open: the
 * first only selected the page (experience audit, 2026-12-31). One press now
 * opens the words under it, caret where it landed, whether the page is a
 * recipe or a chapter's; a press beside the words still only selects.
 */
test.skip(({ isMobile }) => isMobile, "a phone shows one page at a time");
test.beforeEach(({ page }) => openBooksAreBought(page));

const recipe = (id: string, title: string) => ({
  id, method: "manual", source: "test", status: "ready", title, addedAt: 0,
  recipe: {
    title, servings: "4", totalTime: "45 min",
    ingredients: [{ raw: "2 cups bread flour" }],
    instructions: [{ step: 1, text: "Knead the dough until it is smooth." }],
  },
});

/** Selects a page of the open book by its empty foot. */
async function selectPage(page: Page, half: Locator) {
  await half.scrollIntoViewIfNeeded();
  const box = (await half.boundingBox())!;
  await half.click({ position: { x: box.width / 2, y: box.height * 0.8 } });
  await deckSettled(page);
  await expect(half).toHaveClass(/is-focused/);
}

test("one press on a facing page's words edits them, and beside them only selects the page", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.addInitScript((items) => {
    if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
    sessionStorage.setItem("recipeprinter:queue:v1", items);
    sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids: ["r1", "r2", "r3", "r4"] }));
    sessionStorage.setItem("recipeprinter:project-meta:v1", JSON.stringify({
      projectId: "facing-book", cookbookMode: true, cookbookWelcomeCompleted: true,
      cover: { title: "Family Recipes", template: "classic", layout: "typographic" },
      sections: [{ id: "s1", title: "Breads", itemIds: ["r1", "r2", "r3", "r4"] }],
    }));
  }, JSON.stringify([recipe("r1", "Focaccia"), recipe("r2", "Ciabatta"), recipe("r3", "Brioche"), recipe("r4", "Challah")]));
  await page.goto("/print");
  await deckSettled(page);

  // A spread with a recipe on each side.
  const spread = page.locator(".recipe-spread").filter({ has: page.locator(".recipe-spread__page .recipe-card__title").nth(1) }).first();
  const halves = spread.locator(".recipe-spread__page");
  const [left, right] = [halves.nth(0), halves.nth(1)];
  const field = page.locator("#recipe-page-deck [contenteditable='true']:focus, #recipe-page-deck textarea:focus, #recipe-page-deck input:focus");

  for (const [from, to, title] of [[left, right, "Ciabatta"], [right, left, "Focaccia"]] as const) {
    for (const words of [title, "2 cups bread flour", "Knead the dough", "45 min"]) {
      await selectPage(page, from);
      await expect(field).toHaveCount(0);
      await to.getByText(words).first().click();
      await expect(field, `${words}, facing`).toHaveCount(1);
      expect(await field.evaluate((el) => (el as HTMLInputElement).value ?? el.textContent)).toContain(words);
      expect(await to.locator(":focus").count(), "the pressed page's own words").toBe(1);
      await page.keyboard.press("Escape");
      await expect(field).toHaveCount(0);
    }
    // Beside the words: the page is selected, nothing opens.
    await selectPage(page, from);
    await selectPage(page, to);
    await expect(field).toHaveCount(0);
  }
});

/**
 * A page's words opened only to a mouse: Tab reached the page and stopped
 * there (experience audit, 2026-12-31). Enter now opens the first words, Tab
 * and Shift+Tab walk them, saving each, and Escape goes back to the page.
 */
test("a page's words can be edited with the keyboard alone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript((items) => {
    if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
    sessionStorage.setItem("recipeprinter:queue:v1", items);
    sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids: ["r1"] }));
  }, JSON.stringify([recipe("r1", "Focaccia")]));
  await page.goto("/print");
  const card = page.getByRole("group", { name: "Focaccia" }).first();
  await expect(card).toHaveAttribute("tabindex", "0");
  await deckSettled(page);
  await card.focus();
  await page.keyboard.press("Enter");
  const focused = page.locator("#recipe-page-deck :focus");
  const words = () => focused.evaluate((el) => (el as HTMLInputElement).value ?? el.textContent);
  await expect.poll(words).toBe("Focaccia");
  await page.keyboard.type(" Bread");
  await page.keyboard.press("Tab");
  await expect(page.locator(".recipe-card__title").first()).toHaveText("Focaccia Bread");

  const seen = ["Focaccia Bread"];
  for (let at = 0; at < 20 && !seen.at(-1)!.startsWith("Knead"); at += 1) {
    await expect.poll(words).not.toBe(seen.at(-1));
    seen.push((await words())!.trim());
    if (!seen.at(-1)!.startsWith("Knead")) await page.keyboard.press("Tab");
  }
  expect(seen).toEqual(expect.arrayContaining(["45 min", "2 cups bread flour", "Knead the dough until it is smooth."]));
  await page.keyboard.press("Shift+Tab");
  await expect.poll(words).toBe(seen.at(-2));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Focaccia Bread" }).first()).toBeFocused();
});
