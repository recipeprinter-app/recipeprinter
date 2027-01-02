import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { AS_OWNER, FIRESTORE, firestoreRunning, returningUser, signIn, signedIn } from "./account";
import { chooseCookbookTab, KEPT_RECIPES, keepRecipesHere, keptHere } from "./savedRecipes";

/**
 * A returning cook's recipes, from the home page to a cookbook made of them
 * (Amelia, 2027-01-01): nothing is imported again, nothing saved is changed,
 * and no welcome or "Imported" message covers a book whose price was beside the
 * button. Signed in and out, at both sizes. Which card shows, and whose:
 * components/SavedWorkCard.test.tsx, lib/savedWork.test.ts.
 */

const SHOTS = process.env.SAVED_WORK_SHOTS;
const COUNT = KEPT_RECIPES.length;
const saved = (page: Page) => page.getByRole("region", { name: "Pick up where you left off" });
async function homeForCookbooks(page: Page) {
  await page.goto("/");
  await chooseCookbookTab(page);
}
const rows = (page: Page) => page.getByRole("button", { name: /^More actions for / });

for (const who of ["out", "in"] as const) {
  test(`saved recipes become a cookbook without another import, signed ${who}`, async ({ page, request }) => {
    test.skip(who === "in" && !(await firestoreRunning(request)), "needs the Firestore emulator, which needs Java");
    test.setTimeout(90_000);
    const shot = async (name: string) => {
      if (!SHOTS) return;
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}-${who}.png` });
    };
    await page.goto("/");
    await expect(page.getByPlaceholder("Paste a recipe link").first()).toBeVisible();
    await expect(saved(page)).toHaveCount(0);
    await keepRecipesHere(page);
    if (who === "in") {
      await signIn(page, (await returningUser(request)).email);
      // They move into the account a moment after signing in.
      await expect.poll(() => keptHere(page), { timeout: 20_000 }).toBeNull();
    }
    await homeForCookbooks(page);
    await expect(saved(page)).toContainText(`${COUNT} recipes`);
    await expect(saved(page).getByText("Saved in this browser")).toHaveCount(who === "in" ? 0 : 1);
    await saved(page).scrollIntoViewIfNeeded();
    await shot("1-home");

    // See recipes: the same list, nothing chosen.
    await saved(page).getByRole("link", { name: "My recipes" }).click();
    await expect(rows(page)).toHaveCount(COUNT);
    await expect(page.getByRole("button", { name: /^Create cookbook/ })).toHaveCount(0);
    await shot("2-recipes");

    await homeForCookbooks(page);
    await saved(page).getByRole("link", { name: "Create a cookbook" }).click();
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(COUNT);
    await shot("3-choose");
    const before = await keptHere(page);
    const imports: string[] = [];
    page.on("request", (sent) => {
      if (/\/api\/parse/.test(sent.url()) || /"op":"(reserve|settle)"/.test(sent.postData() ?? "")) imports.push(sent.url());
    });
    await page.getByRole("button", { name: /^Create cookbook/ }).click();
    await expect(page).toHaveURL(/\/print/);
    await expect(page.locator(".recipe-card").filter({ visible: true }).getByText(KEPT_RECIPES[0]!).first()).toBeVisible({ timeout: 20_000 });
    // Past when the welcome comes up over a new book (useCookbookBuild).
    for (let waited = 0; waited < 3000; waited += 250) {
      await expect(page.locator(".cookbook-welcome")).toHaveCount(0);
      await expect(page.getByText(/^Imported \d+ recipes/)).toHaveCount(0);
      await page.waitForTimeout(250);
    }
    await shot("4-cookbook");
    const inBook = await page.evaluate(() =>
      Object.values(sessionStorage).concat(Object.values(localStorage)).join("\n"),
    );
    for (const title of KEPT_RECIPES) expect(inBook).toContain(title);
    expect(imports).toEqual([]);
    expect(await keptHere(page)).toBe(before);

    // And there is now a cookbook to go back to, on its own tab only.
    await page.goto("/");
    await expect(page.getByPlaceholder("Paste a recipe link").first()).toBeVisible();
    await expect(saved(page)).toHaveCount(0);
    await homeForCookbooks(page);
    await expect(saved(page)).toContainText(`${COUNT} recipes`);
    await saved(page).scrollIntoViewIfNeeded();
    await shot("5-home-cookbook");
    if (who === "out") return;
    // The originals are all still there, once each.
    await page.goto("/projects?view=recipes");
    await expect(rows(page)).toHaveCount(COUNT);
    await expect(page.getByText("Loading more recipes")).toHaveCount(0);
    await expect(rows(page)).toHaveCount(COUNT);
    // And gone from a shared computer after signing out.
    await signedIn(page).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(rows(page)).toHaveCount(0);
    await homeForCookbooks(page);
    await expect(page.getByRole("button", { name: "Open account or sign in" })).toBeVisible();
    await expect(saved(page)).toHaveCount(0);
  });
}

/* A cook's projects arrive a moment after the page. The photo cards below used
   to be drawn where the row goes, then pushed off the screen by a blank space
   until it came (Amelia, 2027-01-01). */
test("nothing on the home page moves when a returning cook's projects arrive", async ({ page, request }) => {
  test.skip(!(await firestoreRunning(request)), "needs the Firestore emulator, which needs Java");
  const { email, uid } = await returningUser(request);
  for (const [at, title] of ["Weeknight soups", "Taco night"].entries()) {
    const saved = await request.patch(`${FIRESTORE}/products/recipePrinter/users/${uid}/printProjects/p${at}`, {
      headers: AS_OWNER,
      data: {
        fields: {
          id: { stringValue: `p${at}` }, kind: { stringValue: "printProject" }, ownerUid: { stringValue: uid }, title: { stringValue: title },
          createdAt: { integerValue: "1800000000000" }, updatedAt: { integerValue: "1800000000000" }, recipeCount: { integerValue: "3" },
          coverThumbs: { arrayValue: { values: [{ stringValue: "/images/bruschetta.jpg" }] } }, sections: { arrayValue: { values: [] } }, contentVersion: { integerValue: "2" },
        },
      },
    });
    expect(saved.ok()).toBe(true);
  }
  await signIn(page, email);
  await expect(saved(page).getByRole("listitem")).toHaveCount(2);

  // From here, where the first photo card sits, every frame.
  await page.addInitScript(() => {
    const tops: number[] = [];
    Object.assign(window, { tops });
    const look = () => {
      const card = [...document.querySelectorAll("h3")].find((heading) => heading.textContent === "Less scrolling, more cooking");
      if (card && document.fonts.status === "loaded") tops.push(Math.round(card.getBoundingClientRect().top + scrollY));
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.route(/:8180\//, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await page.goto("/");
  await expect(saved(page).getByRole("listitem")).toHaveCount(2);
  await page.waitForTimeout(500);
  const tops = await page.evaluate(() => (window as unknown as { tops: number[] }).tops);
  expect(tops.length).toBeGreaterThan(20);
  expect(Math.max(...tops) - Math.min(...tops), [...new Set(tops)].join(", ")).toBeLessThanOrEqual(2);
});
