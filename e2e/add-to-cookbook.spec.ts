import { expect, test } from "./guarded";
import { firestoreRunning, returningUser, savedProjectIds, signIn } from "./account";
import { untilHydrated } from "./hydrated";
import { LINK, addFirstRecipe, saved } from "./workspace";

/**
 * A cook with a cookbook comes back to the homepage with one more recipe,
 * picks the book, and the recipe goes in beside the ones already there.
 *
 * Needs a real browser because opening a saved book replaces the whole queue
 * after it loads: an import that lands first is wiped by the book. Who is
 * asked, and where each answer goes, is components/PrinterWorkspace.test.tsx.
 */
const SECOND_LINK = "https://www.wikipedia.org/recipes/second-lemon-herb-chicken";

test("a recipe added on the homepage joins the cookbook they pick", async ({ page, request }, testInfo) => {
  test.skip(!(await firestoreRunning(request)), "needs the Firestore emulator, which needs Java");
  test.skip(testInfo.project.name === "iphone", "a phone's sign-in is a redirect");
  const { email, uid } = await returningUser(request);
  await signIn(page, email);
  await page.goto("/projects");
  const newCookbook = page.getByRole("button", { name: "New cookbook" }).first();
  await untilHydrated(newCookbook);
  await newCookbook.click();
  await expect(page).toHaveURL(/\/print$/);
  await addFirstRecipe(page);
  let projectId = "";
  await expect(async () => {
    [projectId = ""] = await savedProjectIds(request, uid);
    expect(projectId).toBeTruthy();
  }).toPass();
  await saved(page);

  await page.goto("/");
  const question = page.getByRole("dialog", { name: "Add to which cookbook?" });
  const field = page.getByPlaceholder("Paste a recipe link").first();
  await untilHydrated(field);
  await field.fill(SECOND_LINK);
  await question.getByRole("button", { name: /1 recipe/ }).click();
  await expect(page).toHaveURL(new RegExp(`/print\\?project=${projectId}`));

  await expect
    .poll(() =>
      page.evaluate(() => {
        const queue = JSON.parse(sessionStorage.getItem("recipeprinter:queue:v1") ?? "[]");
        const items = Array.isArray(queue) ? queue : (queue.items ?? []);
        return items.filter((it: { status: string }) => it.status === "ready").map((it: { originalUrl?: string }) => it.originalUrl);
      }),
    )
    .toEqual([LINK, SECOND_LINK]);
  // Kept in the same book, not a second one.
  await saved(page);
  expect(await savedProjectIds(request, uid)).toEqual([projectId]);
});
