import { expect, test } from "./guarded";
import { RECIPE_PRINT_TEMPLATE_OPTIONS } from "../lib/printTemplates";
import { showTheme } from "./printOverflow";

/**
 * Clicking "Ingredients" on a Typewriter card dropped the colon the theme draws
 * after it onto a line of its own, and "(on back)" vanished (Amelia,
 * 2026-12-31): the open heading was a full-width field.
 *
 * The rule, in every theme, for both headings: opening one moves nothing. The
 * heading keeps its height, so what the theme draws after it stays on its line,
 * the field hugs the words, and the note beside them stays. It holds while the
 * words change too. Needs a real browser: it's layout.
 */
test.skip(({ isMobile }) => isMobile, "clicking into a heading is the desktop deck");

test("opening a heading leaves everything beside it where it was", async ({ page }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => {
    if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
    const recipe = {
      title: "Lemon Pasta",
      ingredients: Array.from({ length: 9 }, (_, i) => ({ raw: `${i + 1} cups of thing ${i + 1}` })),
      // Enough to run onto the back, so Steps says so beside its heading.
      instructions: Array.from({ length: 9 }, (_, i) => ({ step: i + 1, text: "Stir the pot slowly and keep going until everything is combined and hot." })),
    };
    const item = { id: "r1", method: "manual", source: "test", status: "ready", title: recipe.title, addedAt: 0, recipe };
    sessionStorage.setItem("recipeprinter:queue:v1", JSON.stringify([item]));
    sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids: ["r1"] }));
  });
  await page.goto("/print?ids=r1&size=card-6x4");
  await expect(page.locator("#recipe-page-deck .recipe-card").first()).toBeVisible({ timeout: 60_000 });

  const moved: string[] = [];
  for (const { id: theme } of RECIPE_PRINT_TEMPLATE_OPTIONS) {
    await showTheme(page, theme);
    for (const [name, section] of [["Ingredients", "ingredients"], ["Steps", "method"]] as const) {
      const heading = page.locator(`#recipe-page-deck .recipe-card__${section} .recipe-card__label`).first();
      const note = heading.locator(".recipe-card__continued-inline");
      const words = heading.locator(".recipe-card__label-inline");
      const field = page.getByRole("textbox", { name: `${name} heading` });
      const height = () => heading.evaluate((el) => (el as HTMLElement).offsetHeight);
      const notes = await note.count();
      if (section === "method") expect(notes, `${theme}: Steps says it runs onto the back`).toBe(1);
      const [closed, closedWidth] = [await height(), await words.evaluate((el) => (el as HTMLElement).offsetWidth)];

      await words.click({ position: { x: 5, y: 5 } });
      // The first press can only select the recipe; the next opens the heading.
      if ((await field.count()) === 0) await words.click({ position: { x: 5, y: 5 } });
      await expect(field).toBeFocused();
      const where = `${theme} ${name}`;
      if (Math.abs((await height()) - closed) > 1) moved.push(`${where}: ${closed}px tall, ${await height()}px open`);
      if ((await note.count()) !== notes) moved.push(`${where}: the note beside it went`);
      const openWidth = await heading.evaluate((el) => (el.firstElementChild as HTMLElement).offsetWidth);
      if (Math.abs(openWidth - closedWidth) > 2) moved.push(`${where}: ${closedWidth}px wide, ${openWidth}px open`);

      await field.fill("For it all");
      if (Math.abs((await height()) - closed) > 1) moved.push(`${where}: ${closed}px tall, ${await height()}px once typed in`);
      const cut = await field.evaluate((el) => el.scrollWidth - el.clientWidth);
      if (cut > 1) moved.push(`${where}: the field cuts ${cut}px off its words`);
      await page.keyboard.press("Escape");
      await expect(field).toHaveCount(0);
    }
  }
  expect(moved).toEqual([]);
});
