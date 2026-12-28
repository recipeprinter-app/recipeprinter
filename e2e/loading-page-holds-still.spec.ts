import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { LINK, RECIPE_TITLE, deckSettled, pasteOnFrontDoor } from "./workspace";

/**
 * A recipe card or full page is drawn in one place from start to finish: the
 * empty page, the loading page and the recipe that lands all stand on the same
 * spot, at the same size (Amelia, 2026-12-27).
 *
 * The empty page used to sit against the top of a phone's deck, where a real
 * page leaves room for its toolbar, so it dropped when a recipe came. And an
 * import sent to a page already holding recipes showed "No recipes yet", then
 * the loading page, then moved it again as the earlier recipes loaded in above
 * it. Browsers counted that as a big jump, on whichever page the cook went
 * back to. Watched frame by frame, because the end state was always right.
 */

type Seen = { kind: "empty" | "loading" | "recipe"; x: number; y: number; w: number; h: number };

const recipe = (id: string, title: string) => ({
  id,
  method: "manual",
  source: "test",
  status: "ready",
  title,
  addedAt: 0,
  recipe: { title, ingredients: [{ raw: "1 cup flour" }], instructions: [{ step: 1, text: "Mix and bake." }] },
});

/** Notes, every frame, where the page the cook is looking at stands. */
async function watchThePage(page: Page): Promise<void> {
  await page.addInitScript((title) => {
    const seen: Seen[] = [];
    (window as unknown as { __seen: Seen[] }).__seen = seen;
    const note = () => {
      const deck = document.querySelector("#recipe-page-deck");
      if (deck) {
        const landed = Array.from(deck.querySelectorAll<HTMLElement>(".recipe-page-slide .recipe-page-scaler")).find((el) =>
          el.textContent?.includes(title),
        );
        const now = {
          empty: deck.querySelector<HTMLElement>(".recipe-page-empty__sheet"),
          loading: deck.querySelector<HTMLElement>(".recipe-page-pending__sheet"),
          recipe: landed ?? null,
        };
        for (const kind of ["empty", "loading", "recipe"] as const) {
          const rect = now[kind]?.getBoundingClientRect();
          if (!rect?.width) continue;
          const last = seen[seen.length - 1];
          const at = { kind, x: rect.x, y: rect.y, w: rect.width, h: rect.height };
          if (last?.kind === kind && (["x", "y", "w", "h"] as const).every((key) => Math.abs(last[key] - at[key]) < 0.5)) continue;
          seen.push(at);
        }
      }
      requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
  }, RECIPE_TITLE);
}

const seenOn = (page: Page) => page.evaluate(() => (window as unknown as { __seen: Seen[] }).__seen);

for (const viewport of [
  { width: 384, height: 653 },
  { width: 320, height: 581 },
  { width: 1280, height: 900 },
]) {
  for (const cardSize of ["letter", "card-6x4"]) {
    test.describe(`${viewport.width}px, ${cardSize}`, () => {
      test.use({ viewport });

      for (const earlier of [0, 2]) {
        test(`${earlier} earlier recipes`, async ({ page }) => {
          await watchThePage(page);
          await page.goto("/robots.txt");
          await page.evaluate(
            ({ seed, cardSize }) => {
              localStorage.setItem("recipeprinter:print-settings:v1", JSON.stringify({ cardSize }));
              localStorage.setItem("recipeprinter:import-unlimited:v1", "true");
              sessionStorage.setItem("recipeprinter:queue:v1", JSON.stringify(seed));
              sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids: seed.map((item) => item.id) }));
            },
            { seed: earlier ? [recipe("r1", "Pancakes"), recipe("r2", "Waffles")] : [], cardSize },
          );
          await page.route("**/api/parse", async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 1_500));
            await route.continue();
          });
          if (earlier) {
            await page.goto("/features");
            await pasteOnFrontDoor(page, LINK);
          } else {
            await page.goto("/print");
            await page.locator(".recipe-page-empty__sheet").getByRole("button").click();
            await page.getByRole("dialog").getByPlaceholder("Paste a recipe link").fill(LINK);
          }
          await expect(page.locator(".recipe-card").filter({ hasText: RECIPE_TITLE }).first()).toBeVisible();
          await deckSettled(page);
const seen = await seenOn(page);
          const kinds = [...new Set(seen.map((at) => at.kind))];
          expect(kinds, "never says it's empty with recipes on it").toEqual(
            earlier ? ["loading", "recipe"] : ["empty", "loading", "recipe"],
          );
          const landed = seen[seen.length - 1];
          const moved = seen.filter((at) => (["x", "y", "w", "h"] as const).some((key) => Math.abs(at[key] - landed[key]) > 1));
          expect(moved, `stood somewhere other than where the recipe is (${JSON.stringify(landed)})`).toEqual([]);
        });
      }
    });
  }
}
