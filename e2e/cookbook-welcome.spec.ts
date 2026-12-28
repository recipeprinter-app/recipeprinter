import { expect, test } from "./guarded";
import { LINK, RECIPE_TITLE, closeCookbookWalkthrough, startAddingRecipes } from "./workspace";

/**
 * A new cookbook's welcome, on one screen (2026-12-28). "Start adding
 * recipes" goes to the Add dialog, and adding there is adding. "Look around
 * first" leaves the cook in the empty book with nothing else opened, where the
 * Studio card is its short self until the book has a recipe.
 */
test("the new-cookbook welcome looks around, or adds the first recipe to the book", async ({ page }) => {
  const start = async () => {
    await page.goto("/cookbook-maker");
    await page.getByRole("button", { name: /Start a cookbook/ }).first().click();
    await expect(page).toHaveURL(/\/print$/);
  };
  // The Studio card is in the settings on a computer, and in Pages on a phone.
  const phone = () => page.locator(".recipe-mobile-topbar").isVisible();
  const card = page.locator(".book-designer").filter({ visible: true });
  const showCard = async () => {
    if (await phone()) await page.getByRole("button", { name: "Pages", exact: true }).filter({ visible: true }).first().click();
    await expect(card).toHaveCount(1);
  };

  await start();
  const welcome = page.locator(".cookbook-welcome");
  await welcome.getByRole("button", { name: "Look around first" }).click();
  await expect(welcome).toHaveCount(0);
  await expect(page.locator(".recipe-add-dialog")).toHaveCount(0);
  await showCard();
  await expect(card.getByRole("listitem")).toHaveCount(0);
  await expect(card.getByRole("button")).toHaveCount(2);

  await start();
  const add = await startAddingRecipes(page);
  // A whole link goes in on its own, with nothing to press.
  await add.getByPlaceholder("Paste a recipe link").fill(LINK);
  await expect(add).toHaveCount(0);
  // In the book, once: the contents page names it. (The rail's thumbnail of
  // that page draws a second copy of the list.)
  await expect(page.getByText(RECIPE_TITLE).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("list", { name: "Contents entries" }).first().getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("list", { name: "Contents entries" }).first().getByText(RECIPE_TITLE)).toHaveCount(1);
  await showCard();
  await expect(card.getByRole("listitem")).not.toHaveCount(0);
});

/**
 * A signed-out cook's way to keep a book is Save, which signs them in. The
 * phone's top bar offered it from the start, but the desktop header held it
 * back until the first recipe, so an empty book on a computer had no Save at
 * all. Every width offers it on a book that hasn't had a recipe yet: the save
 * cloud in the header, and a row of the "⋯" in the phone's top bar.
 */
test("a new signed-out cookbook offers Save at every width", async ({ page }) => {
  const missing: string[] = [];
  for (const { name, width, height } of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "phone", width: 390, height: 844 },
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const tab = page.getByRole("tab", { name: /cookbook/i });
    await expect(async () => {
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: 1_000 });
    }).toPass();
    await page.getByRole("button", { name: /Start a cookbook/ }).first().click();
    await expect(page).toHaveURL(/\/print$/);
    // Every new book opens with its welcome, the Cookbook tab's included.
    await closeCookbookWalkthrough(page);

    // The save cloud on a computer; in the phone layout, a row of the bar's
    // "⋯" (Amelia, 2026-12-16). By the layout shown, not the width: a phone
    // keeps the phone layout in a wide window.
    const phoneBar = page.locator(".recipe-mobile-topbar");
    const phone = await phoneBar.isVisible();
    if (phone) await phoneBar.getByRole("button", { name: "More", exact: true }).click();
    const save = page.getByRole(phone ? "menuitem" : "button", { name: "Sign in to save to Projects" });
    await save
      .filter({ visible: true })
      .first()
      .waitFor({ state: "visible", timeout: 5_000 })
      .catch(() => missing.push(name));
    if (phone) await page.keyboard.press("Escape");
  }
  expect(missing).toEqual([]);
});

/**
 * On the narrowest phones (320px: an iPhone SE, or any iPhone with Display
 * Zoom) the whole welcome fits the screen, both buttons included, with nothing
 * past its edge. On 2026-12-16 a cook's buttons, whose labels didn't wrap, were
 * wider than the sheet, so the words ran off the right edge and slid sideways.
 */
test("the new-cookbook welcome fits every screen, the smallest phone included", async ({ page }) => {
  await page.goto("/cookbook-maker");
  await page.getByRole("button", { name: /Start a cookbook/ }).first().click();
  await expect(page).toHaveURL(/\/print$/);
  const welcome = page.locator(".cookbook-welcome");
  await expect(welcome).toBeVisible();
  for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 700, height: 600 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    // Once it has settled at this size.
    await expect(welcome.getByRole("button", { name: "Look around first" })).toBeInViewport({ ratio: 1 });
    const past = await welcome.evaluate((panel) => {
      const box = panel.getBoundingClientRect();
      return {
        scrolls: panel.scrollHeight > panel.clientHeight + 1 || panel.scrollWidth > panel.clientWidth + 1,
        past: [...panel.querySelectorAll<HTMLElement>("h2, p, span, button")]
          .filter((el) => el.getBoundingClientRect().right > box.right + 0.5)
          .map((el) => el.textContent),
      };
    });
    expect(past, `at ${size.width}px`).toEqual({ scrolls: false, past: [] });
  }
});
