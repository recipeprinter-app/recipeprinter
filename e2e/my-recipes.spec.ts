import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { AS_OWNER, FIRESTORE, firestoreRunning, grantPro, returningUser, savedProjectIds, savedProjectText, signIn } from "./account";
import { KEPT_RECIPES, keepRecipesHere, keptHere } from "./savedRecipes";
import { RECIPE_TITLE, addFirstRecipe, deckSettled, saved, selectedPage } from "./workspace";

/**
 * My recipes, and the line between printing one recipe and making a project
 * (Amelia, 2027-01-01). What is listed where: lib/myRecipes.test.ts. The list
 * itself: components/projects/RecipeLibrary.test.tsx. Here: what only a browser
 * shows, crossing between that page and /print.
 */

const [PUMPKIN, BRUSCHETTA] = KEPT_RECIPES as [string, string, ...string[]];
const title = (page: Page) => page.getByRole("banner").locator(".rp-project-title");

test("the page fits at every width, and every view keeps its search and filters in place", async ({ page }) => {
  await page.goto("/");
  await keepRecipesHere(page);
  await page.goto("/projects");
  await expect(page.getByRole("button", { name: PUMPKIN, exact: true })).toBeVisible();
  for (const view of ["Recipes", "Projects", "All"]) {
    const button = page.getByRole("group", { name: "Show" }).getByRole("button", { name: view, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("My recipes");
    for (const width of [1280, 768, 390, 320, 280]) {
      await page.setViewportSize({ width, height: 800 });
      const past = await page.locator("main").evaluate((main) =>
        [...main.querySelectorAll("a, button, input, h1, h2, h3")]
          .filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5)
          .map((el) => el.textContent || el.getAttribute("aria-label")),
      );
      expect(past, `${view} at ${width}px`).toEqual([]);
    }
  }
});

test("one recipe keeps its formatting under Recipes, becomes a project with a second, and a project they have is only added to", async ({ page, request }) => {
  test.skip(!(await firestoreRunning(request)), "needs the Firestore emulator, which needs Java");
  test.setTimeout(120_000);
  const { email, uid } = await returningUser(request);
  // Printing several recipes together is Pro. The one-recipe half is the same on any plan.
  await grantPro(request, uid);
  await page.goto("/");
  await keepRecipesHere(page);
  await signIn(page, email);
  await expect.poll(() => keptHere(page), { timeout: 20_000 }).toBeNull();

  // Opened, one recipe goes by its own name, with nothing to rename or count.
  await page.goto("/projects");
  await page.getByRole("button", { name: PUMPKIN, exact: true }).click();
  await expect(title(page)).toHaveText(PUMPKIN);
  await expect(page.getByRole("button", { name: /, rename$/ })).toHaveCount(0);
  await expect(page.getByRole("banner").getByText("1 recipe")).toHaveCount(0);

  // Changed, it is saved on its own, under its recipe.
  await deckSettled(page);
  const line = selectedPage(page).getByText("2 cups flour").first();
  await line.click();
  await page.keyboard.press("End");
  await page.keyboard.type(", sifted");
  await page.keyboard.press("Tab");
  await expect.poll(async () => (await savedProjectIds(request, uid)).length, { timeout: 20_000 }).toBe(1);
  await saved(page);
  const [printId = ""] = await savedProjectIds(request, uid);
  await expect.poll(() => savedProjectText(request, uid, printId)).toContain("sifted");
  // Beside the recipe they saved, which still says what it said.
  await expect
    .poll(async () => {
      const kept = await request.get(`${FIRESTORE}/products/recipePrinter/users/${uid}/recipes?pageSize=300`, { headers: AS_OWNER });
      const { documents = [] } = (await kept.json()) as { documents?: unknown[] };
      const pumpkin = documents.map((entry) => JSON.stringify(entry)).filter((entry) => entry.includes(PUMPKIN));
      return pumpkin.map((entry) => entry.includes("sifted")).sort();
    }, { timeout: 20_000 })
    .toEqual([false, true]);

  await page.goto("/projects");
  const recipe = page.getByRole("button", { name: PUMPKIN, exact: true });
  await expect(recipe).toBeVisible();
  await expect(page.locator(`a[href="/print?project=${printId}"]`)).toHaveCount(0);
  await recipe.click();
  await expect(page).toHaveURL(new RegExp(`project=${printId}|/print$`));
  await expect(page.getByText(/flour, sifted/).filter({ visible: true }).first()).toBeVisible();
  await expect(title(page)).toHaveText(PUMPKIN);

  // A second recipe makes the same work a project, its edits kept.
  await page.getByRole("button", { name: /^Add more recipes/ }).click();
  await addFirstRecipe(page);
  await expect(page.getByRole("banner").getByText("2 recipes")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Recipe cards .+, rename$/ })).toBeVisible();
  await expect.poll(() => savedProjectText(request, uid, printId)).toContain(RECIPE_TITLE);
  expect(await savedProjectText(request, uid, printId)).toContain("sifted");
  expect(await savedProjectIds(request, uid)).toEqual([printId]);
  await saved(page);

  // Now under Projects. Another recipe added to it from the list joins what is there.
  await page.goto("/projects");
  await expect(page.locator(`a[href="/print?project=${printId}"]`)).toBeVisible();
  await page.getByRole("button", { name: `More actions for ${BRUSCHETTA}` }).click();
  await page.getByRole("menuitem", { name: "Add to project" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Recipe cards.*2 recipes/ }).click();
  await expect(page.getByRole("banner").getByText("3 recipes")).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => savedProjectText(request, uid, printId)).toContain(BRUSCHETTA);
  const now = await savedProjectText(request, uid, printId);
  for (const kept of [PUMPKIN, RECIPE_TITLE, "sifted"]) expect(now).toContain(kept);
  expect(await savedProjectIds(request, uid)).toEqual([printId]);
});
