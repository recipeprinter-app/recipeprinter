import { expect, test } from "./guarded";
import { measure, memory, openLargeBook, settle, typeInOpenRecipe } from "./largeBook";
import { closeCookbookWalkthrough } from "./workspace";

/**
 * A large cookbook stays quick to work in. The slowdown that keeps coming back
 * is one edit redrawing every recipe: invisible in a small book, and a wait on
 * each key in a big one. Counted, not timed: how many components React draws
 * and how many nodes the page holds are the same on every run and every
 * machine, where milliseconds aren't.
 *
 * Each limit is what a 120-recipe book took on 2026-12-31 plus a quarter. Over
 * one, look for a value rebuilt on every render reaching the rail or the deck
 * (`deckChangedProps` and `railChangedProps` name it). Raise a limit only for something the
 * cook can see. The measuring script is e2e/perf.spec.ts.
 */
const RECIPES = 120;
const LIMITS = {
  /** 4,612. One more render per recipe on each commit adds about 1,900. */
  typing: 5_800,
  /** 23,378 for eight jumps. */
  moving: 29_000,
  /** 22,514 once open. */
  nodes: 28_000,
};

test("a 120-recipe cookbook doesn't redraw itself for one edit", async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== "chromium" || isMobile, "counted through Chromium's own tools");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await openLargeBook(page, RECIPES);
  await page.goto("/print");
  await closeCookbookWalkthrough(page);
  await expect(page.locator("[data-rail-recipe]")).toHaveCount(RECIPES, { timeout: 60_000 });

  const open = await memory(page, cdp, "open");
  const moving = await measure(page, cdp, "moving", async () => {
    for (const n of [10, 40, 80, 115, 60, 5, 95, 30]) {
      await page.locator(`[data-rail-recipe="r${n}"]`).first().click();
      await settle(page);
    }
  });
  const typing = await measure(page, cdp, "typing", async () => {
    await page.locator('[data-rail-recipe="r60"]').first().click();
    await settle(page);
    await typeInOpenRecipe(page);
  });

  // Something was counted: a hook React stopped calling would pass every limit.
  expect(typing.componentsRendered, JSON.stringify(typing)).toBeGreaterThan(500);
  expect.soft(typing.componentsRendered, JSON.stringify(typing)).toBeLessThan(LIMITS.typing);
  expect.soft(moving.componentsRendered, JSON.stringify(moving)).toBeLessThan(LIMITS.moving);
  expect.soft(open.domNodes).toBeLessThan(LIMITS.nodes);
});
