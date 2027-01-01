import { expect, test } from "./guarded";
import { untilHydrated } from "./hydrated";
import { returningUser, signIn } from "./account";

/**
 * The Recipes / Projects switch heads /projects in place of a title (Amelia, 2027-01-01):
 * at the left edge, on one line, inside the page at every width, with New beside it
 * (under it on the narrowest), and the page still named for whoever can't see it.
 */
test("the Recipes / Projects switch heads the page at every width", async ({ page, request }) => {
  const { email } = await returningUser(request);
  await signIn(page, email);
  await page.goto("/projects");

  const header = page.locator("main > header").first();
  const switcher = header.getByRole("group", { name: "Show" });
  await untilHydrated(switcher.getByRole("button", { name: "Recipes" }));

  for (const view of ["Recipes", "Projects"] as const) {
    await switcher.getByRole("button", { name: view }).click();
    await expect(switcher.getByRole("button", { name: view })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(view);

    for (const width of [1280, 768, 390, 320, 280]) {
      await page.setViewportSize({ width, height: 800 });
      const at = await header.evaluate((el) => {
        const edge = el.getBoundingClientRect();
        const fresh = el.querySelector('[aria-haspopup="menu"]')!.getBoundingClientRect();
        const [first, last] = [...el.querySelectorAll('[role="group"] button')].map((button) => button.getBoundingClientRect());
        return { left: first.left - edge.left, sameLine: Math.abs(first.top - last.top) < 1, newBeside: fresh.top < last.bottom && fresh.left > last.right, newUnder: fresh.top >= last.bottom, room: edge.right - Math.max(last.right, fresh.right) };
      });
      expect(Math.abs(at.left), `${view} at ${width}px`).toBeLessThanOrEqual(1);
      expect(at.sameLine, `${view} at ${width}px`).toBe(true);
      expect(at.newBeside || (width < 320 && at.newUnder), `New, ${view} at ${width}px`).toBe(true);
      expect(at.room, `${view} at ${width}px`).toBeGreaterThanOrEqual(-0.5);
    }
  }
});
