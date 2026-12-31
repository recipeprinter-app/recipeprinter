import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { PASSWORD, enterPassword, firestoreRunning, returningUser, savedProjectIds, signedIn } from "./account";
import { pasteOnFrontDoor, RECIPE_TITLE } from "./workspace";

/**
 * "Pick up where you left off" on the home page, through the whole trip: work
 * begun signed out is offered there, kept by signing in from it, offered to
 * the account it went into, and to nobody once that account signs out. Which
 * project, and every kind of owner: lib/pickUpProject.test.ts.
 */

const card = (page: Page) => page.getByRole("region", { name: "Pick up where you left off" });
const onThePage = (page: Page) =>
  expect(page.locator(".recipe-card").filter({ visible: true }).getByText(RECIPE_TITLE).first()).toBeVisible();

test("a signed-out recipe is offered on the home page, kept by signing in, and gone after signing out", async ({ page, request }) => {
  test.skip(!(await firestoreRunning(request)), "needs the Firestore emulator, which needs Java");
  test.setTimeout(90_000);
  const { email, uid } = await returningUser(request);

  await page.goto("/");
  await expect(page.getByPlaceholder("Paste a recipe link").first()).toBeVisible();
  await expect(card(page)).toHaveCount(0);

  await pasteOnFrontDoor(page);
  await onThePage(page);
  await page.goto("/");
  await expect(card(page)).toContainText(RECIPE_TITLE);
  await expect(card(page)).toContainText("Only saved in this browser.");
  if (process.env.PICK_UP_SHOTS) await page.screenshot({ path: `${process.env.PICK_UP_SHOTS}/out-${test.info().project.name}.png`, fullPage: true });

  // Printing it again needs no account.
  await card(page).getByRole("link", { name: "Open recipe" }).click();
  await expect(page).toHaveURL(/\/print\?project=/);
  await onThePage(page);
  await expect(page.locator('input[type="email"]')).toHaveCount(0);

  await page.goto("/");
  await card(page).getByRole("button", { name: "Sign in to keep it" }).click();
  await onThePage(page);
  // One recipe alone never saves itself, so this is the press being kept.
  const byEmail = page.getByRole("button", { name: "Continue with email" });
  const field = page.locator('input[type="email"]').first();
  await expect(byEmail.or(field).first()).toBeVisible();
  if (!(await field.isVisible())) await byEmail.click();
  await field.fill(email);
  await field.press("Enter");
  await enterPassword(page, PASSWORD);
  await expect.poll(async () => (await savedProjectIds(request, uid)).length).toBe(1);

  await page.goto("/");
  await expect(card(page)).toContainText(RECIPE_TITLE);
  await expect(card(page).getByRole("link", { name: "See all projects" })).toBeVisible();
  await expect(card(page)).not.toContainText("Only saved in this browser.");
  if (process.env.PICK_UP_SHOTS) await page.screenshot({ path: `${process.env.PICK_UP_SHOTS}/in-${test.info().project.name}.png`, fullPage: true });

  await signedIn(page).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Open account or sign in" })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});
