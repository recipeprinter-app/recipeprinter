import { expect, test } from "./guarded";
import { closeCookbookWalkthrough, openBooksAreBought } from "./workspace";

test.beforeEach(({ page }) => openBooksAreBought(page));

test.skip(({ isMobile }) => !isMobile, "the phone's sheets");

/**
 * The "Sign in to save your cookbook" bubble hung over an open sheet, on top
 * of its title and its Close, so the sheet couldn't be closed there. Every
 * sheet the phone's toolbar opens has to cover it.
 */
test("the sign-in bubble stays under every sheet the phone toolbar opens", async ({ page }) => {
  const book = ["Minestrone", "Banana Bread", "Leek Soup", "Plain Toast"].map((title, index) => ({
    id: `r${index}`, method: "manual", source: "test", status: "ready", title, addedAt: 0,
    recipe: { title, ingredients: [{ raw: "1 cup flour" }], instructions: [{ step: 1, text: "Mix and bake." }] },
  }));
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
  const hint = page.locator(".rp-signin-hint");
  await expect(hint).toBeVisible();
  // On its own it is on top, so its X can be pressed.
  await hint.getByRole("button", { name: "Dismiss" }).click({ trial: true });

  // Not there at all (the Add dialog takes it away) is as good as underneath.
  const onTop = () =>
    page.evaluate(() => {
      const el = document.querySelector(".rp-signin-hint");
      if (!el) return false;
      const box = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    });

  // Pages is a full view of its own, which hides the bubble
  // (phone-organize.spec.ts).
  const tiles = page.locator(".recipe-mobile-toolbar__btn:visible").filter({ hasNotText: "Pages" });
  const count = await tiles.count();
  expect(count).toBeGreaterThan(1);
  for (let index = 0; index < count; index += 1) {
    const name = (await tiles.nth(index).innerText()).trim();
    await tiles.nth(index).click();
    await expect.poll(onTop, { message: `${name}: the bubble is over the sheet`, timeout: 5_000 }).toBe(false);
    await page.keyboard.press("Escape");
    await expect.poll(onTop, { message: `${name}: the bubble is back once the sheet closes`, timeout: 5_000 }).toBe(true);
  }
});
