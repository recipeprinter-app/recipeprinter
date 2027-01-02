import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { closeCookbookWalkthrough, deckSettled, openBooksAreBought } from "./workspace";

/**
 * Customizing on a phone, the page stays in view above the sheet: every sheet
 * that changes the page stops short of it, its lists open below it, and
 * closing it leaves the cook on the page they were on.
 *
 * Real layout, so a real browser. Recipes come from session storage.
 */

async function open(page: Page, cookbook: boolean, size = "card-6x4") {
  await page.addInitScript((cookbook) => {
    const item = (id: string, title: string) => ({
      id, method: "manual", source: "test", status: "ready", title, addedAt: 0,
      recipe: { title, ingredients: [{ raw: "1 cup peas" }, { raw: "2 cups stock" }], instructions: [{ step: 1, text: "Simmer until soft." }] },
    });
    const items = ["Pea Soup", "Lemon Chicken", "Plum Cake", "Corn Bread", "Bean Stew", "Apple Pie"].map((title, at) => item(`r${at}`, title));
    sessionStorage.setItem("recipeprinter:queue:v1", JSON.stringify(items));
    sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids: items.map(({ id }) => id) }));
    if (cookbook) sessionStorage.setItem("recipeprinter:project-meta:v1", JSON.stringify({ cookbookIntent: true, sections: [{ id: "s1", title: "Dinners", itemIds: items.map(({ id }) => id) }] }));
  }, cookbook);
  await page.goto(`/print?size=${size}`);
  if (cookbook) await closeCookbookWalkthrough(page);
  await expect(page.locator("#recipe-page-deck .recipe-card").filter({ visible: true }).first()).toBeVisible();
}

const sheet = (page: Page) => page.locator(".recipe-design-panel.is-mobile-open");
const tool = (page: Page, name: string) => page.locator(".recipe-mobile-toolbar__btn").filter({ hasText: name, visible: true }).click();

const scrollToPage = (page: Page, at: number) =>
  page.locator("#recipe-page-deck").evaluate((deck, at) => {
    const pages = [...deck.querySelectorAll<HTMLElement>(".recipe-spread__cell, .recipe-page-slide:not(.recipe-page-slide--spread)")];
    deck.scrollTop += pages[at]!.getBoundingClientRect().top - deck.getBoundingClientRect().top;
  }, at);

/** The page showing the most, and whether it shows whole over the sheet. */
const inView = (page: Page) =>
  page.evaluate(() => {
    const deck = document.querySelector("#recipe-page-deck")!.getBoundingClientRect();
    const panel = document.querySelector(".recipe-design-panel.is-mobile-open")?.getBoundingClientRect();
    const floor = Math.min(deck.bottom, panel?.top ?? Infinity);
    const boxes = [...document.querySelectorAll("#recipe-page-deck .recipe-page-scaler")].map((each) => each.getBoundingClientRect());
    const showing = boxes.map((box) => Math.round(Math.min(box.bottom, floor) - Math.max(box.top, deck.top)));
    const shown = Math.max(0, ...showing);
    const at = showing.findIndex((each) => each >= shown - 2);
    const box = boxes[at];
    return { at, top: box ? Math.round(box.top - deck.top) : null, shown, whole: box ? box.top >= deck.top && box.bottom <= floor : false,
      // Pages with more than a sliver showing. Full pages may show the next one's head.
      pages: showing.filter((each) => each > 4).length };
  });

for (const { cookbook, size, kind } of [
  { cookbook: false, size: "card-6x4", kind: "cards" },
  { cookbook: false, size: "letter", kind: "full pages" },
  { cookbook: true, size: "card-6x4", kind: "cookbook" },
]) {
  for (const viewport of [{ width: 375, height: 553 }, { width: 390, height: 844 }]) {
    test(`${kind} at ${viewport.width}x${viewport.height}: the page shows over its settings`, async ({ page }) => {
      await page.setViewportSize(viewport);
      if (cookbook) await openBooksAreBought(page);
      await open(page, cookbook, size);
      // Partway through the deck, or at its end, so a page lost on the way shows.
      const start = size === "letter" ? 5 : 3;
      await scrollToPage(page, start);
      await page.waitForTimeout(400);
      const before = await inView(page);
      /** A 4x6 card's preview has that card and no other in it. */
      const alone = (name: string) =>
        size === "card-6x4" && !cookbook && expect.poll(async () => (await inView(page)).pages, { message: `${name}: one card in view` }).toBe(1);
      expect(before.at).toBeGreaterThan(0);

      if (!cookbook) {
        // Size shows the page too, whole and on its own, whichever is picked.
        await tool(page, "Size");
        await expect.poll(async () => (await inView(page)).at, { message: "Size: the same page" }).toBe(before.at);
        const tiles = sheet(page).locator(".print-format-toggle__tile");
        const own = size === "letter" ? 0 : 1;
        for (const at of [own, 1 - own, own]) {
          await tiles.nth(at).click();
          await deckSettled(page);
          await expect.poll(async () => inView(page), { message: `Size, tile ${at}` }).toMatchObject({ at: before.at, whole: true, pages: 1 });
        }
        await sheet(page).getByRole("button", { name: /^Close/ }).click();
        await expect(sheet(page)).toHaveCount(0);
        await deckSettled(page);
        await scrollToPage(page, start);
        await expect.poll(() => inView(page), { message: "Size closed" }).toEqual(before);
      }

      for (const name of [cookbook ? "Basics" : "Theme", "Layout"]) {
        await tool(page, name);
        if (name !== "Layout") {
          // The theme list shows the page too, and stays through a pick.
          await expect(sheet(page)).toBeVisible();
          // Once the pages have moved into place: Safari scrolled along with them.
          await page.waitForTimeout(500);
          expect(await inView(page), "the theme list").toMatchObject({ at: before.at, whole: true });
          await alone("the theme list");
          const theme = sheet(page).locator(".recipe-template-option").nth(2);
          await theme.click();
          await expect(theme).toHaveAttribute("aria-pressed", "true");
          await deckSettled(page);
          await expect.poll(async () => (await inView(page)).at, { message: "the same page in the new theme" }).toBe(before.at);
          if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${kind.replace(" ", "-")}-${viewport.width}-list.png` });
          await sheet(page).locator(".recipe-template-customize").first().click();
        }
        await expect.poll(async () => (await inView(page)).shown, { message: name }).toBeGreaterThan(150);
        await expect.poll(async () => (await inView(page)).at, { message: `${name}: the same page` }).toBe(before.at);
        await expect.poll(async () => (await inView(page)).whole, { message: `${name}: the whole page` }).toBe(true);
        await alone(name);

        if (name !== "Layout") {
          // Its list stays below the page, and open through a pick.
          const title = page.locator("#recipe-page-deck .recipe-card__title").first();
          const font = () => title.evaluate((el) => getComputedStyle(el).fontFamily);
          const was = await font();
          await sheet(page).getByRole("button", { name: /^Title font/ }).click();
          const menu = page.locator(".anchored-menu");
          await expect(menu).toBeVisible();
          const top = (await sheet(page).boundingBox())!.y;
          expect((await menu.boundingBox())!.y).toBeGreaterThanOrEqual(top);
          await menu.getByRole("menuitemradio", { name: "Anton" }).click();
          await expect(menu.getByRole("menuitemradio", { name: "Anton" })).toHaveAttribute("aria-checked", "true");
          await expect.poll(font).not.toBe(was);
          await expect.poll(async () => (await inView(page)).at, { message: "the same page after a pick" }).toBe(before.at);
          // The body font's part comes into view, wherever the page was.
          await page.keyboard.press("Escape");
          await page.locator("#recipe-page-deck").evaluate((deck) => (deck.scrollTop = 0));
          await sheet(page).getByRole("button", { name: /^Body font/ }).click();
          await menu.getByRole("menuitemradio").nth(4).click();
          await expect
            .poll(() =>
              page.evaluate(() => {
                const deck = document.querySelector("#recipe-page-deck")!.getBoundingClientRect();
                return [...document.querySelectorAll("#recipe-page-deck .recipe-card__ingredients")].some((el) => {
                  const box = el.getBoundingClientRect();
                  return box.height > 0 && box.top >= deck.top && box.top + 20 < deck.bottom;
                });
              }),
            )
            .toBe(true);
          // A press on the page closes the list, then the sheet.
          await page.locator("#recipe-page-deck").click({ position: { x: 100, y: 80 } });
          await expect(menu).toHaveCount(0);
          await expect(sheet(page)).toBeVisible();
          // Reset is by the heading, and only while there's something to reset.
          const reset = sheet(page).getByRole("button", { name: "Reset to theme defaults" });
          await reset.click();
          await expect.poll(font).toBe(was);
          await expect(reset).toHaveCount(0);
          // The pick lays the pages out again first.
          await deckSettled(page);
          await scrollToPage(page, start);
          await expect.poll(async () => (await inView(page)).at, { message: "back on the page" }).toBe(before.at);
        }
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${kind.replace(" ", "-")}-${viewport.width}-${name}.png` });
        if (name === "Layout") {
          // No row is squeezed for being in half a sheet.
          const fields = sheet(page).getByRole("button", { name: "Recipe headings & fields" });
          const room = await fields.evaluate((row) => row.querySelector(".recipe-design-drill__title")!.getBoundingClientRect().top - row.getBoundingClientRect().top);
          expect(room, "room above Recipe headings & fields").toBeGreaterThanOrEqual(12);
        }
        // The sheet closes by its X, or a press on the page.
        if (name === "Layout") await sheet(page).getByRole("button", { name: "Close recipe design" }).click();
        else await page.locator("#recipe-page-deck").click({ position: { x: 100, y: 80 } });
        await expect(sheet(page)).toHaveCount(0);
        await expect.poll(() => inView(page), { message: `${name} closed` }).toEqual(before);
      }
    });
  }
}
