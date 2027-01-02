import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./guarded";
import { PASSWORD, firestoreRunning, returningUser, signedIn } from "./account";
import { untilHydrated } from "./hydrated";

/**
 * My recipes lists projects together, newest first, each saying whether
 * it is a cookbook or recipes (Amelia, 2027-01-01). A tile's menu
 * button is the page's smallest control, never bigger than "Import recipes": the
 * old rename and delete stood 40px square, a third taller than every button
 * around them (2026-12-03). Real rendered size, so a browser test: both kinds,
 * at a computer's width and a phone's.
 */

test.beforeEach(async ({ request }) => {
  test.skip(!(await firestoreRunning(request)), "needs the Firestore emulator, which needs Java");
});

const FIRESTORE = "http://127.0.0.1:8180/v1/projects/demo-recipeprinter/databases/(default)/documents";

/** A saved project's listed document, as the workspace's save writes it (contentVersion 2). */
async function seedProject(request: APIRequestContext, uid: string, id: string, kind: "cookbook" | "printProject", title: string, now: number) {
  const response = await request.patch(`${FIRESTORE}/products/recipePrinter/users/${uid}/printProjects/${id}`, {
    headers: { Authorization: "Bearer owner" },
    data: {
      fields: {
        id: { stringValue: id },
        kind: { stringValue: kind },
        ownerUid: { stringValue: uid },
        title: { stringValue: title },
        createdAt: { integerValue: String(now) },
        updatedAt: { integerValue: String(now) },
        recipeCount: { integerValue: "3" },
        coverThumbs: { arrayValue: { values: [] } },
        sections: { arrayValue: { values: [] } },
        contentVersion: { integerValue: "2" },
      },
    },
  });
  expect(response.ok()).toBe(true);
}

test("cookbooks and recipe cards share one list, and a tile's menu stays small", async ({ page, request }) => {
  const { email, uid } = await returningUser(request);
  await seedProject(request, uid, "tile-book", "cookbook", "Grandma's Sunday dinners", 1_798_000_000_000);
  await seedProject(request, uid, "tile-cards", "printProject", "Weeknight soups", 1_798_100_000_000);
  // Signed in on /projects itself: signing in on the homepage and then
  // leaving it raced the homepage's own refresh in WebKit.
  await page.goto("/projects");
  const account = page.getByRole("button", { name: "Open account or sign in" });
  await untilHydrated(account);
  await account.click();
  await page.getByRole("button", { name: "Sign in or sign up" }).click();
  const field = page.locator('input[type="email"]').first();
  await field.fill(email);
  await field.press("Enter");
  // The signed-out page has a Sign in button of its own, so the form's is
  // found inside the dialog.
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="password"]').fill(PASSWORD);
  await dialog.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(signedIn(page)).toBeVisible();

  await expect(page.getByRole("main").getByRole("heading", { level: 3 })).toHaveText(["Weeknight soups", "Grandma's Sunday dinners", "Create project"]);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const reference = (await page.getByRole("link", { name: "Import recipes" }).boundingBox())!.height;
    for (const [title, kind] of [
      ["Grandma's Sunday dinners", "Cookbook"],
      ["Weeknight soups", "Recipes"],
    ] as const) {
      const tile = page.getByRole("listitem").filter({ hasText: title });
      await expect(tile.getByText(kind, { exact: true })).toBeVisible();
      const more = tile.getByRole("button", { name: `More actions for ${title}` });
      const box = (await more.boundingBox())!;
      expect(box.height, `${title} at ${width}px, against Import recipes (${reference}px)`).toBeLessThanOrEqual(reference);
      expect(box.width, `${title} at ${width}px is square`).toBeLessThanOrEqual(reference);
      // The dots stay light on their dark ground, hovered and open: they went
      // as dark as it on hover (Amelia, 2027-01-01).
      const ink = () => more.evaluate((button) => getComputedStyle(button.querySelector("svg")!).color);
      const light = await ink();
      await more.hover();
      await page.waitForTimeout(300); // past the colour's own fade
      expect(await ink(), `${title}'s dots, hovered`).toBe(light);
      await more.click();
      expect(await ink(), `${title}'s dots, open`).toBe(light);
      await expect(page.getByRole("menuitem")).toHaveText(["Rename", "Duplicate", "Delete"]);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menuitem")).toHaveCount(0);
    }
  }

  // The filter lists one kind, and All brings both back.
  await page.getByRole("button", { name: "See all" }).click();
  const titles = page.getByRole("main").getByRole("heading", { level: 3 });
  for (const [choice, left] of [
    ["Cookbooks", ["Grandma's Sunday dinners", "Create project"]],
    ["Printed recipes", ["Weeknight soups", "Create project"]],
    ["All recipes", ["Weeknight soups", "Grandma's Sunday dinners", "Create project"]],
  ] as const) {
    await page.getByRole("button", { name: /^Filter projects/ }).click();
    await page.getByRole("menuitemradio", { name: choice, exact: true }).click();
    await expect(titles).toHaveText([...left]);
  }
});
