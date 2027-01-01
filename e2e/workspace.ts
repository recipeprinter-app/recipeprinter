import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect } from "./guarded";
import reply from "./fixtures/cookpilot-reply.json";
import { returningUser, savedProjectIds, savedProjectText, signIn } from "./account";

/**
 * Driving the print workspace: starting a book, reaching a page, and waiting
 * for it to hold still. Shared by every spec that builds something.
 */

export const LINK = "https://www.wikipedia.org/recipes/lemon-herb-chicken";
export const RECIPE_TITLE = reply.recipe.title;

/**
 * Every cookbook this browser opens signed out is one it bought, so its design
 * tools (chapters, themes, layouts, page editing) are unlocked. For specs
 * about those tools themselves; the specs about buying test the locked book.
 *
 * Signed out, the browser's own record of what it bought is the only answer
 * (lib/cookbookUnlocks.ts), so this answers that record with whichever book is
 * open. Signed in, the account's record wins: grant Studio instead
 * (./account `grantStudio`). Call before the first `goto`; it holds for every
 * tab the test opens.
 */
export async function openBooksAreBought(page: Page): Promise<void> {
  await page.context().addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (this: Storage, key: string) {
      if (key !== "recipeprinter:cookbook-unlocks:v1") return read.call(this, key);
      const meta = JSON.parse(read.call(sessionStorage, "recipeprinter:project-meta:v1") ?? "{}") as { projectId?: string };
      return meta.projectId ? JSON.stringify({ [meta.projectId]: { unlockedAt: 1 } }) : null;
    };
  });
}

/** Every new cookbook opens under its welcome; this closes it with Escape. */
export async function closeCookbookWalkthrough(page: Page): Promise<void> {
  const welcome = page.locator(".cookbook-welcome");
  await expect(welcome).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(welcome).toHaveCount(0);
}

/** Gets a new cookbook to its Add dialog, and returns it: through the welcome's
    "Start adding recipes", or already there for someone on Studio. */
export async function startAddingRecipes(page: Page): Promise<Locator> {
  const welcome = page.locator(".cookbook-welcome");
  const add = page.locator(".recipe-add-dialog");
  await expect(welcome.or(add)).toBeVisible();
  if (await welcome.isVisible()) await welcome.getByRole("button", { name: "Start adding recipes" }).click();
  await expect(welcome).toHaveCount(0);
  await expect(add).toBeVisible();
  return add;
}

/**
 * Pastes a link into the home page's box, or a landing page's, and waits for the print page. There
 * is no Enter: a whole link arriving at once starts on its own, and `fill`
 * enters it that way, so an Enter after it lands on a page already leaving.
 *
 * Cleared and filled again until the page moves, because a link that arrives
 * before React has the field only waits there for the button.
 */
export async function pasteOnFrontDoor(page: Page, link: string = LINK): Promise<void> {
  const field = page.getByPlaceholder("Paste a recipe link").first();
  await expect(async () => {
    if (!/\/print$/.test(page.url())) {
      await field.fill("", { timeout: 2_000 });
      await field.fill(link, { timeout: 2_000 });
    }
    await expect(page).toHaveURL(/\/print$/, { timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
}

/**
 * A new cookbook's first recipe, from one link, as a cook adds it: the
 * welcome opens the Add dialog, which adds it the way it always does.
 * Leaves the book open with the recipe in it, or on its way.
 */
export async function addFirstRecipe(page: Page, link: string = LINK): Promise<void> {
  const add = await startAddingRecipes(page);
  const field = add.getByPlaceholder("Paste a recipe link");
  await expect(field).toBeVisible();
  // Arriving whole, it goes in and closes the dialog (see `pasteOnFrontDoor`).
  await field.fill(link);
  await expect(add).toHaveCount(0);
}

/** Signs in, starts a cookbook from one link, and returns the project's id once it is on the account with that recipe. */
export async function startCookbook(
  page: Page,
  request: APIRequestContext,
  account?: { email: string; uid: string },
): Promise<{ uid: string; email: string; projectId: string }> {
  const { email, uid } = account ?? (await returningUser(request));
  if (!account) await signIn(page, email);
  else await page.goto("/");
  const before = await savedProjectIds(request, uid);

  const tab = page.getByRole("tab", { name: /cookbook/i });
  // A tab pressed while the page is still settling after sign-in can be lost.
  await expect(async () => {
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: 1_000 });
  }).toPass();
  // The Cookbook tab opens an empty book (no link field) under its welcome;
  // the recipe goes in from inside it, as a cook's first one does.
  await page.getByRole("button", { name: /Start a cookbook/ }).first().click();
  // Someone with a cookbook already is asked which one (components/WhichCookbookDialog).
  if (before.length > 0) {
    const question = page.getByRole("dialog", { name: "Which cookbook?" });
    await question.getByRole("button", { name: /Create a new cookbook/ }).click();
  }
  await expect(page).toHaveURL(/\/print$/);
  await addFirstRecipe(page);
  await expect(page.locator("#recipe-add-dialog-title")).toHaveCount(0);
  // The first match can be the page rail, which a phone keeps hidden.
  await expect(page.getByText(RECIPE_TITLE).filter({ visible: true }).first()).toBeVisible();

  let projectId = "";
  await expect(async () => {
    projectId = (await savedProjectIds(request, uid)).find((id) => !before.includes(id)) ?? "";
    expect(projectId).toBeTruthy();
    // With its recipe: that can land in a later save than the book.
    expect(await savedProjectText(request, uid, projectId)).toContain(RECIPE_TITLE);
  }).toPass();
  return { uid, email, projectId };
}

/** Recipe design's Layout tab, for every recipe (the panel's book-wide
    settings every theme shares). */
export async function showBookSettings(page: Page) {
  await expect(page.getByRole("complementary", { name: "Recipe design" })).toBeVisible();
  const customize = page.getByRole("button", { name: "Layout", exact: true }).filter({ visible: true });
  if ((await customize.count()) > 0 && (await customize.first().getAttribute("aria-pressed")) !== "true") {
    await customize.first().click();
  }
}

/** Recipe design's Basics tab, where every theme's tile is (a card's phone
    has a Theme button of its own). A pick stays there; calling this again is harmless. */
export async function openThemes(page: Page) {
  const basics = page.getByRole("button", { name: /^(Basics|Theme)$/ }).filter({ visible: true });
  if ((await basics.count()) > 0) await basics.first().click();
  await expect(page.locator(".recipe-template-option").filter({ visible: true }).first()).toBeVisible();
}

/** Sets every recipe's Photo placement, from Recipe design's Layout. */
export async function choosePhotoPlacement(page: Page, placement: string) {
  await showBookSettings(page);
  const trigger = page.getByRole("button", { name: /^Photo placement/ }).filter({ visible: true }).first();
  if ((await trigger.innerText()).trim() === placement) return;
  await trigger.click();
  await page.getByRole("menuitemradio", { name: new RegExp(`^${placement}`) }).click();
  await expect(trigger).toContainText(placement);
}

/** Picks a theme from the library. */
export async function pickTheme(page: Page, theme: string) {
  await openThemes(page);
  const option = page.locator(`.recipe-template-option--${theme}`).filter({ visible: true });
  // The seasonal themes sit behind their own toggle.
  if ((await option.count()) === 0) await page.getByRole("button", { name: /seasonal themes/i }).filter({ visible: true }).first().click();
  await option.first().click();
  // A phone's sheet stays for the next pick, over the bottom bar.
  const sheet = page.locator(".recipe-design-panel.is-mobile-open");
  if ((await sheet.count()) > 0) {
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  }
}

/** The page the deck is showing, where its editable fields are. */
export const selectedPage = (page: Page): Locator => page.getByRole("region", { name: "Selected page" });

/** Picking a page smooth-scrolls the deck to it; a click during the scroll
    lands on whatever passes under it. Wait until it has stopped. */
export async function deckSettled(page: Page) {
  await expect(page.locator(".recipe-print-shell--measuring")).toHaveCount(0);
  const deck = page.locator("#recipe-page-deck");
  let last = -1;
  await expect
    .poll(async () => {
      const now = await deck.evaluate((el) => el.scrollTop + el.scrollLeft).catch(() => 0);
      const still = now === last;
      last = now;
      return still;
    }, { intervals: [150] })
    .toBe(true);
}

/** Opens the recipe's own page from the page rail (desktop). */
export async function openRecipePage(page: Page) {
  await page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name: new RegExp(RECIPE_TITLE) }).click();
  await deckSettled(page);
}

/** The header's save state once everything has been written. */
export async function saved(page: Page) {
  await expect(page.getByRole("banner").getByRole("button", { name: "Saved to Projects" })).toBeVisible();
}
