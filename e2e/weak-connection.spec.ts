import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { firestoreRunning, savedProjectText } from "./account";
import { deckSettled, openRecipePage, selectedPage, startCookbook } from "./workspace";

/**
 * A kitchen's connection drops and crawls while the cook keeps typing. Nothing they typed is lost:
 * not what was typed with no connection, nor what was typed while an earlier save was on its way.
 */
test.beforeEach(async ({ request }, testInfo) => {
  test.skip(!(await firestoreRunning(request)), "needs the Firestore emulator, which needs Java");
  test.skip(testInfo.project.name === "iphone", "desktop flow; phones reach pages through the structure sheet");
});

const FIRESTORE = /127\.0\.0\.1:8180/;
const field = (page: Page, name: string) => selectedPage(page).getByRole("textbox", { name, exact: true });
const type = async (page: Page, name: string, value: string) => {
  await field(page, name).fill(value);
  await field(page, name).press("Tab");
};
const saved = (request: APIRequestContext, book: { uid: string; projectId: string }, name: string, value: string) =>
  expect
    .poll(async () =>
      new RegExp(`"${name}":\\s*\\{\\s*"(stringValue|integerValue)":\\s*"${value}"`).test(
        await savedProjectText(request, book.uid, book.projectId),
      ), { timeout: 60_000 })
    .toBe(true);

test("what's typed with no connection, then over a slow one, is all saved", async ({ page, request }) => {
  test.setTimeout(150_000);
  const book = await startCookbook(page, request);
  await deckSettled(page);
  await openRecipePage(page);

  let refused = 0;
  await page.route(FIRESTORE, (route) => {
    refused += 1;
    return route.abort("internetdisconnected");
  });
  await type(page, "Servings", "6");
  // A save was tried and failed, so what follows is a recovery and not a first try.
  await expect.poll(() => refused).toBeGreaterThan(0);
  await page.unroute(FIRESTORE);
  await saved(request, book, "servings", "6");

  let started = 0;
  await page.route(FIRESTORE, async (route) => {
    started += 1;
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    await route.continue().catch(() => {});
  });
  await type(page, "Servings", "7");
  await expect.poll(() => started).toBeGreaterThan(0);
  // "Time" until it's typed over: the recipe has a prep and a cook time.
  await field(page, "Time").fill("40 min");
  await page.keyboard.press("Tab");
  await type(page, "Servings", "8");
  await page.unroute(FIRESTORE);
  await saved(request, book, "servings", "8");
  await saved(request, book, "cookTime", "40 min");

  await page.reload();
  await deckSettled(page);
  await openRecipePage(page);
  await expect(field(page, "Servings")).toHaveValue("8");
  await expect(field(page, "Cook time")).toHaveValue("40 min");
});
