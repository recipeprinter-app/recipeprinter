import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { untilHydrated } from "./hydrated";
import { firestoreRunning, returningUser, savedProjectIds, signIn } from "./account";
import { LINK, RECIPE_TITLE, deckSettled, openRecipePage, saved, selectedPage, addFirstRecipe } from "./workspace";

/**
 * Print as recipe cards, end to end: the one part of linked recipes that needs
 * a real browser, because it navigates (the book is set aside on the way to a
 * new card job) and then reopens the book. The merge rule, answers, removal
 * and purchase gates are unit tests (lib/linkedRecipe*.test.ts).
 *
 * Desktop only: a phone reaches pages through the structure sheet, and its
 * sign-in is a redirect.
 */

test.beforeEach(async ({ request }, testInfo) => {
  test.skip(!(await firestoreRunning(request)), "needs the Firestore emulator, which needs Java");
  test.skip(testInfo.project.name === "iphone", "desktop flow; phones reach pages through the structure sheet");
});

const FIRESTORE = "http://127.0.0.1:8180/v1/projects/demo-recipeprinter/databases/(default)/documents";

async function cardsTitle(request: APIRequestContext, uid: string, bookId: string): Promise<string> {
  const id = (await savedProjectIds(request, uid)).find((each) => each !== bookId);
  const response = await request.get(`${FIRESTORE}/products/recipePrinter/users/${uid}/printProjects/${id}`, {
    headers: { Authorization: "Bearer owner" },
  });
  return (await response.json()).fields.title.stringValue;
}

async function linkedRecordsText(request: APIRequestContext, uid: string): Promise<string> {
  const response = await request.get(`${FIRESTORE}/products/recipePrinter/users/${uid}/linkedRecipes`, {
    headers: { Authorization: "Bearer owner" },
  });
  return response.text();
}

const servings = (page: Page) => selectedPage(page).getByRole("textbox", { name: "Servings", exact: true });

test("cards printed from a book are saved under its name, and an edit on one is offered to the book, never made there", async ({
  page,
  request,
}) => {
  // A book with one recipe in it, started from Projects.
  const { email, uid } = await returningUser(request);
  await signIn(page, email);
  await page.goto("/projects");
  const newProject = page.getByRole("button", { name: "Create project" });
  await untilHydrated(newProject);
  await newProject.click();
  await page.getByRole("menuitem", { name: "Cookbook" }).click();
  await expect(page).toHaveURL(/\/print$/);
  await addFirstRecipe(page);
  await expect(page.getByText(RECIPE_TITLE).filter({ visible: true }).first()).toBeVisible();
  let projectId = "";
  await expect(async () => {
    [projectId = ""] = await savedProjectIds(request, uid);
    expect(projectId).toBeTruthy();
  }).toPass();
  await saved(page);

  await page.getByRole("banner").getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: /Print as recipe cards/ }).click();
  const dialog = page.getByRole("dialog", { name: "Print as recipe cards" });
  // Every recipe is ticked already.
  await expect(dialog.getByRole("checkbox", { name: `Don't add ${RECIPE_TITLE}`, exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: /Print as a recipe card/ }).click();

  // A card job of that recipe.
  await expect(page).toHaveURL(/\/print$/);
  await deckSettled(page);
  const rail = page.getByRole("navigation", { name: "Pages" });
  await expect(rail.getByText(RECIPE_TITLE).first()).toBeVisible();

  // An edit on the card is there for the book to be offered.
  await openRecipePage(page);
  await servings(page).fill("7");
  await servings(page).press("Tab");
  await expect
    .poll(async () => /"servings":\s*\{\s*"(stringValue|integerValue)":\s*"7"/.test(await linkedRecordsText(request, uid)))
    .toBe(true);

  // The cards are saved as their own project, beside the book, with one recipe.
  await expect.poll(async () => (await savedProjectIds(request, uid)).length).toBe(2);

  // Saved under the book's name (its cover's title), but one recipe on its own
  // goes by the recipe's.
  await saved(page);
  await expect(page.getByRole("banner").getByText(RECIPE_TITLE)).toBeVisible();
  await expect(page.getByRole("button", { name: /, rename$/ })).toHaveCount(0);
  expect(await cardsTitle(request, uid, projectId)).toMatch(/^Recipe cards from /);
  await page.goto(`/print?project=${projectId}`);
  await deckSettled(page);

  // The book asks first. Its recipe is untouched until the cook says yes.
  const offer = page.locator(".recipe-toast");
  await expect(offer).toContainText(`${RECIPE_TITLE} was updated in`);
  await openRecipePage(page);
  await expect(servings(page)).not.toHaveValue("7");
  await offer.getByRole("button", { name: "Apply changes" }).click();
  await expect(servings(page)).toHaveValue("7");
  await expect(offer).toHaveCount(0);
  await saved(page);
  expect(await savedProjectIds(request, uid)).toHaveLength(2);
});
