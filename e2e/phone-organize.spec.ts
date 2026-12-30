import { expect, test } from "./guarded";
import { closeCookbookWalkthrough, openBooksAreBought } from "./workspace";

// About the design tools themselves, in a book that was bought.
test.beforeEach(({ page }) => openBooksAreBought(page));

test.skip(({ isMobile }) => !isMobile, "the phone's Pages view");

/**
 * A phone's Organize on a book whose recipes came with categories: filter to
 * one, select all of it and move it into a new chapter, its name ready to type.
 *
 * Signed out on purpose. The "Sign in to save" bubble hung over the open Pages
 * view, its arrow on Organize's Done instead of the account button it is about,
 * and covered the filter.
 */
test("a category's recipes move into a new chapter from the phone's Pages view", async ({ page }) => {
  const recipe = (id: string, title: string, tags: string[]) => ({
    id, method: "manual", source: "test", status: "ready", title, addedAt: 0,
    recipe: { title, tags, ingredients: [{ raw: "1 cup flour" }], instructions: [{ step: 1, text: "Mix and bake." }] },
  });
  const book = [
    recipe("r1", "Minestrone", ["Soups", "Weeknight"]),
    recipe("r2", "Banana Bread", ["Baking"]),
    recipe("r3", "Leek Soup", ["Soups"]),
    recipe("r4", "Plain Toast", []),
  ];
  await page.addInitScript((items) => {
    if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
    const ids = (JSON.parse(items) as Array<{ id: string }>).map((item) => item.id);
    sessionStorage.setItem("recipeprinter:queue:v1", items);
    sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids }));
    sessionStorage.setItem(
      "recipeprinter:project-meta:v1",
      JSON.stringify({ cookbookIntent: true, sections: [{ id: "s1", title: "Dinners", itemIds: ids }] }),
    );
  }, JSON.stringify(book));
  await page.goto("/print");
  await closeCookbookWalkthrough(page);
  await expect(page.locator(".rp-signin-hint")).toBeVisible();

  await page.locator(".recipe-deck-page-count__button").first().click();
  await page.getByRole("button", { name: "Organize", exact: true }).click();
  const filter = page.getByRole("button", { name: /^Filter recipes/ });
  await filter.click();
  await page.getByRole("menuitemcheckbox", { name: /^Soups/ }).click();
  await filter.click();
  await expect(page.getByRole("button", { name: /^Select (Minestrone|Leek Soup|Banana Bread|Plain Toast)$/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Select all" }).click();
  await page.getByRole("button", { name: "Move to" }).click();
  await page.getByRole("menuitem", { name: "Add chapter" }).click();

  // Open on the new chapter, its name focused, holding exactly those two.
  await expect(page.locator(".recipe-pages-view__chapter-title")).toBeFocused();
  await expect(page.locator(".recipe-pages-view [data-drop-recipe]")).toHaveCount(2);
});
