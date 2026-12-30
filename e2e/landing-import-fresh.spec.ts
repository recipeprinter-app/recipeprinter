import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { LINK, RECIPE_TITLE, deckSettled, addFirstRecipe, pasteOnFrontDoor } from "./workspace";

/**
 * A printing landing page's import box opens a printable page, even when the
 * last thing this browser had open was a cookbook.
 *
 * It used to hand the recipe to /print, which reopens the working copy, so a
 * cook who had a cookbook open found their recipe added to the book instead of
 * a page to print (Round 1 brief, R1-01). The book is set aside, the way the
 * homepage sets it aside, and stays on this device's shelf. The cookbook pages'
 * own button still starts a cookbook.
 */

const SECOND_LINK = "https://www.wikipedia.org/recipes/second-lemon-herb-chicken";

async function workingCopy(page: Page) {
  return page.evaluate(() => {
    const meta = JSON.parse(sessionStorage.getItem("recipeprinter:project-meta:v1") ?? "{}");
    const queue = JSON.parse(sessionStorage.getItem("recipeprinter:queue:v1") ?? "[]");
    const shelf = JSON.parse(localStorage.getItem("recipeprinter:local-projects:v1") ?? "[]");
    return {
      cookbook: Boolean(meta.cookbookMode),
      projectId: String(meta.projectId ?? ""),
      urls: (Array.isArray(queue) ? queue : (queue.items ?? [])).map((it: { url?: string }) => it.url ?? null),
      shelf: JSON.stringify(shelf),
    };
  });
}

test("a printing page's import opens a printable page, not the open cookbook", async ({ page }) => {
  // A cookbook, started from a cookbook page's own button, with a recipe in it.
  await page.goto("/cookbook-maker");
  await page.getByRole("button", { name: /Start a cookbook/ }).first().click();
  await expect(page).toHaveURL(/\/print$/);
  await addFirstRecipe(page);
  await expect(page.getByText(RECIPE_TITLE).filter({ visible: true }).first()).toBeVisible();
  await expect.poll(async () => (await workingCopy(page)).cookbook).toBe(true);
  const book = await workingCopy(page);

  // Then a printing landing page's import box.
  await page.goto("/print-recipe-from-website");
  await pasteOnFrontDoor(page, SECOND_LINK);

  await expect(page.locator(".recipe-card").filter({ hasText: RECIPE_TITLE }).first()).toBeVisible();
  const after = await workingCopy(page);
  expect(after.cookbook, "opened as a printable page, not the cookbook").toBe(false);
  expect(after.projectId, "a new project, not the book's").not.toBe(book.projectId);
  expect(after.urls, "only the new recipe").not.toContain(LINK);
  expect(after.shelf, "the book is still on this device").toContain(book.projectId);
});

/**
 * While the next recipe is still being read, the deck stays on its loading
 * page, even on a page that arrives with an earlier recipe already on it.
 *
 * A new Pro member (recording 01a261b4, 2026-12-10, Android Chrome) imported a
 * second recipe from a landing page. /print reopened with her first card plus
 * the loading page for the new one. The deck went to the loading page, then
 * jumped back up to the old card when that card's layout landed: its "first
 * layout" reset always parked on page one. She pressed Print, and printed
 * the old recipe again.
 */
test.describe("an earlier card on the page", () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test("the deck waits on the new recipe's loading page, not the card before it", async ({ page }) => {
    await page.goto("/print-recipe-from-website");
    await pasteOnFrontDoor(page, LINK);
    await expect(page.locator(".recipe-card").filter({ hasText: RECIPE_TITLE }).first()).toBeVisible();

    // A Pro member: the next import joins this card instead of replacing it
    // (`captureImportStartsFresh`). And a parse slow enough to look at.
    await page.evaluate(() => localStorage.setItem("recipeprinter:import-unlimited:v1", "true"));
    let releaseParse = () => {};
    const parseHeld = new Promise<void>((resolve) => (releaseParse = resolve));
    await page.route("**/api/parse", async (route) => {
      if ((route.request().postData() ?? "").includes(SECOND_LINK)) await parseHeld;
      await route.continue();
    });

    await page.goto("/print-recipe-from-website");
    await pasteOnFrontDoor(page, SECOND_LINK);

    const deck = page.locator("#recipe-page-deck");
    const loadingPage = deck.locator("[data-pending-page]");
    await expect(loadingPage).toBeVisible();
    await expect(deck.locator(".recipe-card").filter({ hasText: RECIPE_TITLE }).first()).toBeAttached();
    await deckSettled(page);

    // The loading page is the one in the middle of the deck.
    const inView = await page.evaluate(() => {
      const deckEl = document.querySelector("#recipe-page-deck")!.getBoundingClientRect();
      const pending = document.querySelector("#recipe-page-deck [data-pending-page]")!.getBoundingClientRect();
      const middle = deckEl.top + deckEl.height / 2;
      return pending.top <= middle && pending.bottom >= middle;
    });
    releaseParse();
    expect(inView, "the deck shows the recipe being read").toBe(true);
  });
});

/**
 * The recipe card page opened a full page, and the PDF page put Print on the
 * button (customer experience audit, 2026-12-30). Each opens what it promised,
 * for that job only: the next ordinary recipe is a full page with Print, and
 * the browser's own settings never change.
 */
test("a landing page's recipe opens as the page promised, and the next one as usual", async ({ page }) => {
  const card = page.locator("#recipe-page-deck .recipe-card").filter({ hasText: RECIPE_TITLE }).first();
  const shape = async () => {
    await expect(card).toBeVisible();
    await deckSettled(page);
    const box = (await card.boundingBox())!;
    return box.width > box.height ? "card" : "page";
  };
  const settings = () =>
    page.evaluate(() => [
      JSON.parse(localStorage.getItem("recipeprinter:print-settings:v1") ?? "{}").cardSize ?? "letter",
      localStorage.getItem("recipeprinter:print-primary-action:v1") ?? "print",
    ]);
  const main = (name: RegExp) => page.getByRole("button", { name }).filter({ visible: true }).first();

  await page.goto("/recipe-card-printer");
  await pasteOnFrontDoor(page);
  await expect.poll(shape).toBe("card");
  await page.reload();
  await expect.poll(shape, "a reload keeps it").toBe("card");

  await page.goto("/convert-recipe-to-pdf");
  await pasteOnFrontDoor(page, SECOND_LINK);
  await expect.poll(shape).toBe("page");
  await expect(main(/^Download PDF$/)).toBeVisible();

  await page.goto("/print-recipe-from-website");
  await pasteOnFrontDoor(page, LINK);
  await expect.poll(shape).toBe("page");
  await expect(main(/^Print$/)).toBeVisible();
  await expect(main(/^Download PDF$/)).toHaveCount(0);
  expect(await settings()).toEqual(["letter", "print"]);
});

test("a cookbook page's empty book knows which page it came from", async ({ page }) => {
  await page.goto("/bridal-shower-recipe-book");
  await expect(async () => {
    await page.getByRole("button", { name: "Start a cookbook" }).filter({ visible: true }).first().click({ timeout: 2_000 });
    await expect(page).toHaveURL(/\/print/, { timeout: 5_000 });
  }).toPass();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("recipeprinter:arrival:v1") ?? "{}").opensAs))
    .toBe("cookbook");
});

/** The binder page's button promised a binder, and the builder said cookbook
    and chapters everywhere (customer experience audit, 2026-12-30). */
test("a binder begun from the binder page is a binder on every screen, and after a reload", async ({ page }) => {
  const cookbookWords = async () => {
    const shown = await page.locator("body").innerText();
    const labels = await page.$$eval("[aria-label], [title], [placeholder]", (all) =>
      all.filter((el) => el.checkVisibility()).flatMap((el) => ["aria-label", "title", "placeholder"].map((name) => el.getAttribute(name) ?? "")),
    );
    return [...shown.split("\n"), ...labels].filter((line) => /cookbook|chapter/i.test(line));
  };
  await page.goto("/recipe-binder");
  await expect(async () => {
    await page.getByRole("button", { name: "Start a recipe binder" }).filter({ visible: true }).first().click({ timeout: 2_000 });
    await expect(page).toHaveURL(/\/print/, { timeout: 5_000 });
  }).toPass();
  await expect(page.getByRole("heading", { name: "Create your own recipe binder" })).toBeVisible();
  await page.getByRole("button", { name: "Look around first" }).click();
  await expect(page.getByRole("heading", { name: "Design your binder" })).toBeVisible();
  expect(await cookbookWords()).toEqual([]);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Design your binder" })).toBeVisible();
});
