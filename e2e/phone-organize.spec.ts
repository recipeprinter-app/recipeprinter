import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { closeCookbookWalkthrough, openBooksAreBought } from "./workspace";

// About the design tools themselves, in a book that was bought.
test.beforeEach(({ page }) => openBooksAreBought(page));

test.skip(({ isMobile }) => !isMobile, "the phone's Pages view");

const recipe = (id: string, title: string, tags: string[]) => ({
  id, method: "manual", source: "test", status: "ready", title, addedAt: 0,
  recipe: { title, tags, ingredients: [{ raw: "1 cup flour" }], instructions: [{ step: 1, text: "Mix and bake." }] },
});

/** One chapter of these recipes, on /print. `meta` is more of the book as it was saved. */
async function openBook(page: Page, book: ReturnType<typeof recipe>[], meta: object = {}) {
  await page.addInitScript(({ items, meta }) => {
    if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
    const ids = (JSON.parse(items) as Array<{ id: string }>).map((item) => item.id);
    sessionStorage.setItem("recipeprinter:queue:v1", items);
    sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids }));
    sessionStorage.setItem(
      "recipeprinter:project-meta:v1",
      JSON.stringify({ ...meta, cookbookIntent: true, sections: [{ id: "s1", title: "Dinners", itemIds: ids }] }),
    );
  }, { items: JSON.stringify(book), meta });
  await page.goto("/print");
  await closeCookbookWalkthrough(page);
}

/**
 * A phone's Organize on a book whose recipes came with categories: filter to
 * one, select all of it and move it into a new chapter, its name ready to type.
 *
 * Signed out on purpose. The "Sign in to save" bubble hung over the open Pages
 * view, its arrow on Organize's Done instead of the account button it is about,
 * and covered the filter.
 */
test("a category's recipes move into a new chapter from the phone's Pages view", async ({ page }) => {
  const book = [
    recipe("r1", "Minestrone", ["Soups", "Weeknight"]),
    recipe("r2", "Banana Bread", ["Baking"]),
    recipe("r3", "Leek Soup", ["Soups"]),
    recipe("r4", "Plain Toast", []),
  ];
  await openBook(page, book);
  await expect(page.locator(".rp-signin-hint")).toBeVisible();
  await page.locator(".recipe-deck-page-count__button").first().click();
  await page.getByRole("button", { name: "Organize", exact: true }).click();
  const filter = page.getByRole("button", { name: /^Filter recipes/ });
  await filter.click();
  await page.getByRole("menuitemcheckbox", { name: /^Soups/ }).click();
  await filter.click();
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Select (Minestrone|Leek Soup|Banana Bread|Plain Toast)$/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Select all" }).click();
  await page.getByRole("button", { name: "Move to" }).click();
  await page.getByRole("menuitem", { name: "Add chapter" }).click();

  // Open on the new chapter, its name focused, holding exactly those two.
  await expect(page.locator(".recipe-pages-view__chapter-title")).toBeFocused();
  await expect(page.locator(".recipe-pages-view [data-drop-recipe]")).toHaveCount(2);
});

/**
 * A book sorted A–Z sorts itself again whenever its recipes move. Dragging by
 * hand ends that on a computer; on a phone nothing did, so the recipe went
 * straight back where it had been.
 */
test("a recipe dragged by hand stays put in a book sorted A–Z", async ({ page }) => {
  await openBook(
    page,
    [recipe("r1", "Apple Pie", []), recipe("r2", "Banana Bread", []), recipe("r3", "Tacos", [])],
    { railSortMode: "title" },
  );
  // A chapter opens from Pages, and Organize then arranges what is in it.
  await page.locator(".recipe-deck-page-count__button").first().click();
  await page.locator(".recipe-pages-view [data-drag-chapter]").first().click();
  await page.getByRole("button", { name: "Organize", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sort recipes, sorted A to Z" })).toBeVisible();
  const tiles = page.locator(".recipe-pages-view [data-drop-recipe]");
  const order = () => tiles.evaluateAll((all) => all.map((tile) => (tile as HTMLElement).dataset.dropRecipe));
  await expect.poll(order).toEqual(["r1", "r2", "r3"]);

  const from = (await tiles.nth(2).boundingBox())!;
  const to = (await tiles.nth(0).boundingBox())!;
  const touch = (type: string, x: number, y: number) =>
    tiles.nth(2).dispatchEvent(type, { touches: type === "touchend" ? [] : [{ identifier: 0, clientX: x, clientY: y }], changedTouches: [{ identifier: 0, clientX: x, clientY: y }] });
  await touch("touchstart", from.x + from.width / 2, from.y + from.height / 2);
  // Held until it lifts, as a finger does.
  await expect(page.locator(".recipe-pages-view .is-dragging")).toHaveCount(1);
  await touch("touchmove", to.x + 8, to.y + to.height / 2);
  await touch("touchend", to.x + 8, to.y + to.height / 2);

  // Kept, not only shown for the moment before the book sorts itself again.
  await expect.poll(order).toEqual(["r3", "r1", "r2"]);
  await expect(page.getByRole("button", { name: "Sort recipes", exact: true })).toBeVisible();
  expect(await order()).toEqual(["r3", "r1", "r2"]);
});
