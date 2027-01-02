import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { closeCookbookWalkthrough, openBooksAreBought } from "./workspace";

// About the design tools themselves, in a book that was bought.
test.beforeEach(({ page }) => openBooksAreBought(page));

/**
 * The cookbook organizer, on a book opened straight from session storage (no
 * import, nothing billed).
 *
 * The wide organizer is a desktop layout; phones reorder in their own sheet.
 */
test.skip(({ isMobile }) => isMobile, "the organizer is the desktop rail");

const recipe = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  method: "manual",
  source: "test",
  status: "ready",
  title,
  addedAt: 0,
  recipe: {
    title,
    ingredients: [{ raw: "1 cup flour" }],
    instructions: [{ step: 1, text: "Mix and bake." }],
    image: "/images/tomatoes.svg",
    ...extra,
  },
});

const BOOK = [
  recipe("r1", "Lemon Chicken"),
  recipe("r2", "Banana Bread", { image: undefined }),
  recipe("r3", "Oregano Potatoes", { note: "Grandma's version" }),
  recipe("r4", "Plain Toast", { instructions: [] }),
];

async function openOrganizer(
  page: Page,
  sections?: Array<{ id: string; title: string; itemIds: string[] }>,
  book: Array<ReturnType<typeof recipe>> = BOOK,
) {
  await page.addInitScript(([items, chapters]) => {
    if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
    const queue = JSON.parse(items) as Array<{ id: string }>;
    sessionStorage.setItem("recipeprinter:queue:v1", items);
    sessionStorage.setItem(
      "recipeprinter:print-job:current:v1",
      JSON.stringify({ ids: queue.map((item) => item.id) }),
    );
    sessionStorage.setItem(
      "recipeprinter:project-meta:v1",
      JSON.stringify({
        cookbookIntent: true,
        sections: chapters
          ? JSON.parse(chapters)
          : [{ id: "s1", title: "Dinners", itemIds: queue.map((item) => item.id) }],
      }),
    );
  }, [JSON.stringify(book), sections ? JSON.stringify(sections) : ""] as const);
  await page.goto("/print");
  // A new cookbook opens under its welcome; close it as a cook would.
  await closeCookbookWalkthrough(page);
  await page.locator(".recipe-page-rail__organize").click();
  await expect(page.locator(".recipe-organize-bar")).toBeVisible();
  // Opening animates the panel's width; a menu opened mid-way is closed by it.
  await expect(page.locator(".recipe-print-shell--organize-animating")).toHaveCount(0);
}

test("an active toolbar button looks active", async ({ page }) => {
  await openOrganizer(page);
  const filter = page.getByRole("button", { name: /^Filter recipes/ });
  const sort = page.getByRole("button", { name: /^Sort recipes/ });
  const look = (locator: typeof filter) =>
    locator.evaluate((el) => {
      const style = getComputedStyle(el);
      return `${style.borderColor} ${style.backgroundColor}`;
    });
  await page.mouse.move(0, 0);
  const idleFilter = await look(filter);
  const idleSort = await look(sort);

  // A filter on its own, then an A-Z sort on its own: each shows on its button.
  await filter.click();
  await page.getByRole("menuitemcheckbox", { name: /No photo/ }).click();
  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  expect(await look(filter)).not.toBe(idleFilter);

  await filter.click();
  await page.getByRole("button", { name: "Clear" }).click();
  await page.keyboard.press("Escape");
  await sort.click();
  await page.getByRole("menuitemradio", { name: /A–Z/ }).click();
  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  expect(await look(sort)).not.toBe(idleSort);
});

/**
 * A recipe let go anywhere inside a chapter's frame goes into that chapter.
 * The drop used to be resolved against the nearest card in the WHOLE book, so
 * empty space in a chapter (beside its last card, its padding) handed the
 * recipe to whichever chapter had a card closer to the pointer.
 */
test("a recipe dropped anywhere in a chapter lands in that chapter", async ({ page }) => {
  await openOrganizer(page, [
    { id: "s1", title: "Dinners", itemIds: ["r1", "r2", "r3"] },
    { id: "s2", title: "Breakfast", itemIds: ["r4"] },
  ]);
  const chapter = page.locator('[data-rail-section="s2"]');
  await expect(chapter.locator('[data-rail-recipe="r4"]')).toBeVisible();

  // Every empty part of the frame, one recipe each.
  const spots: Array<[string, (box: DOMRectReadOnly, card: DOMRectReadOnly) => { x: number; y: number }]> = [
    ["beside its last card", (box, card) => ({ x: box.right - 24, y: card.top + card.height / 2 })],
    ["in its bottom padding", (box) => ({ x: box.left + box.width / 2, y: box.bottom - 6 })],
    ["in its left padding", (box, card) => ({ x: box.left + 6, y: card.top + card.height / 2 })],
  ];
  const carried = ["r1", "r2", "r3"];
  for (let index = 0; index < spots.length; index += 1) {
    const [where, spot] = spots[index]!;
    const id = carried[index]!;
    const box = await chapter.evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRectReadOnly);
    const card = await chapter
      .locator('[data-rail-recipe="r4"]')
      .evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRectReadOnly);
    const target = spot(box, card);
    const from = await page.locator(`[data-rail-recipe="${id}"]`).boundingBox();
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 12 });
    await page.mouse.move(target.x, target.y + 1, { steps: 2 });
    await page.mouse.up();
    await expect(chapter.locator(`[data-rail-recipe="${id}"]`), `${id} dropped ${where}`).toHaveCount(1);
  }
});

/**
 * A book's only recipe couldn't be dragged into a chapter (Amelia,
 * 2026-11-23). Both ways a one-recipe book has it: not in a chapter yet, or
 * in another chapter, dropped into an empty one.
 */
test("a book's only recipe can be dragged into a chapter", async ({ page }) => {
  const starts: Array<[string, Array<{ id: string; title: string; itemIds: string[] }>]> = [
    ["not in a chapter", [{ id: "s0", title: "", itemIds: ["r1"] }, { id: "s1", title: "Dinners", itemIds: [] }]],
    ["in another chapter", [{ id: "s2", title: "Breakfast", itemIds: ["r1"] }, { id: "s1", title: "Dinners", itemIds: [] }]],
  ];
  for (const [where, sections] of starts) {
    await page.evaluate(() => sessionStorage.clear()).catch(() => undefined);
    await openOrganizer(page, sections, [recipe("r1", "Lemon Chicken")]);
    const chapter = page.locator('[data-rail-section="s1"]');
    await expect(chapter).toBeVisible();
    const from = await page.locator('[data-rail-recipe="r1"]').boundingBox();
    const box = await chapter.boundingBox();
    const target = { x: box!.x + box!.width / 2, y: box!.y + box!.height - 30 };
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 12 });
    await page.mouse.move(target.x, target.y + 1, { steps: 2 });
    await page.mouse.up();
    await expect(chapter.locator('[data-rail-recipe="r1"]'), `dragged from ${where}`).toHaveCount(1);
  }
});

/**
 * A search kept only the chapters with a match, so a recipe found by searching
 * couldn't be dragged into the chapter it belonged in (Amelia, 2026-12-04).
 * Every chapter stays while searching: those with matches open on just the
 * matches, the rest fold to their heading and still take a drop.
 */
test("a recipe found by search can be dragged into a chapter with no match", async ({ page }) => {
  await openOrganizer(page, [
    { id: "s0", title: "", itemIds: ["r4"] },
    { id: "s1", title: "Dinners", itemIds: ["r1", "r2"] },
    { id: "s2", title: "Breakfast", itemIds: ["r3"] },
    { id: "s3", title: "Sweets", itemIds: [] },
  ]);
  const search = page.getByLabel("Search recipes").first();
  await search.fill("banana");

  await expect(page.locator('[data-rail-recipe="r2"]')).toBeVisible();
  await expect(page.locator('[data-rail-recipe="r1"]')).toHaveCount(0);
  // Every chapter, named or not, is still there; only the one with a match is open.
  for (const id of ["s0", "s2", "s3"]) {
    const chapter = page.locator(`[data-rail-section="${id}"]`);
    await expect(chapter, `${id} kept`).toBeVisible();
    await expect(chapter, `${id} folded`).toHaveClass(/section-group--collapsed/);
  }
  await expect(page.locator('[data-rail-section="s1"]')).not.toHaveClass(/section-group--collapsed/);

  for (const id of ["s2", "s3", "s0"]) {
    const from = await page.locator('[data-rail-recipe="r2"]').boundingBox();
    const head = await page.locator(`[data-rail-section-head="${id}"]`).boundingBox();
    const target = { x: head!.x + head!.width / 2, y: head!.y + head!.height / 2 };
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 12 });
    await page.mouse.move(target.x, target.y + 1, { steps: 2 });
    await page.mouse.up();
    await expect(page.locator(`[data-rail-section="${id}"] [data-rail-recipe="r2"]`), `dropped on ${id}`).toHaveCount(1);
  }

  // Clearing the search gives back the whole book, nothing folded.
  await search.fill("");
  await expect(page.locator('[data-rail-recipe="r1"]')).toBeVisible();
  await expect(page.locator('[data-rail-recipe="r3"]')).toBeVisible();
  await expect(page.locator(".recipe-page-rail__section-group--collapsed")).toHaveCount(0);
});

/**
 * Clicking a recipe in the organizer used to mark it current behind the
 * organizer and leave you there, with the deck still folded away (Amelia,
 * 2026-12-17). A plain click is "take me to it": the organizer closes and the
 * deck shows that recipe. Cmd/Ctrl- and Shift-click still select, in place.
 */
test("a plain click on a recipe closes the organizer and shows it", async ({ page }) => {
  const book = [
    ...BOOK,
    recipe("r5", "Tomato Soup"),
    recipe("r6", "Apple Crumble"),
    recipe("r7", "Pea Risotto"),
    recipe("r8", "Fig Tart"),
  ];
  await openOrganizer(page, [{ id: "s1", title: "Dinners", itemIds: book.map((item) => item.id) }], book);
  const tile = (id: string) => page.locator(`[data-rail-recipe="${id}"] .recipe-page-rail__item-main`);

  // Selecting stays in the organizer.
  await tile("r2").click({ modifiers: ["ControlOrMeta"] });
  await tile("r4").click({ modifiers: ["Shift"] });
  await expect(page.locator(".recipe-organize-bar")).toBeVisible();
  await expect(tile("r3")).toHaveAttribute("aria-pressed", "true");

  // While selecting, a plain click ticks; the bar's X ends that.
  await tile("r6").click();
  await expect(tile("r6")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Stop selecting" }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);

  // Otherwise it goes to the recipe, wherever it is in the book.
  for (const [id, title] of [["r8", "Fig Tart"], ["r1", "Lemon Chicken"]] as const) {
    if (!(await page.locator(".recipe-organize-bar").isVisible())) {
      await page.locator(".recipe-page-rail__organize").click();
      await expect(page.locator(".recipe-organize-bar")).toBeVisible();
      await expect(page.locator(".recipe-print-shell--organize-animating")).toHaveCount(0);
    }
    await tile(id).click();
    await expect(page.locator(".recipe-organize-bar"), `${id}: organizer closed`).toHaveCount(0);
    await expect(page.locator(".recipe-print-shell--organize-animating")).toHaveCount(0);
    const active = page.locator(".recipe-page-deck .recipe-page-slide.is-active");
    await expect(active, `${id}: its spread is current`).toContainText(title);
    // And the deck has scrolled to it: its middle is inside the deck's view.
    await expect
      .poll(
        () =>
          active.evaluate((slide) => {
            const deck = slide.closest(".recipe-page-deck")!.getBoundingClientRect();
            const box = slide.getBoundingClientRect();
            const middle = box.top + box.height / 2;
            return middle > deck.top && middle < deck.bottom;
          }),
        { message: `${id}: on screen` },
      )
      .toBe(true);
    await expect(page.locator(`[data-rail-recipe="${id}"] .recipe-page-rail__item-main`).first()).toHaveAttribute("aria-current", "true");
  }
});

/**
 * A cookbook imported with categories: filter to one, select everything it
 * shows, and move it into a new chapter named on the spot. Categories only find
 * recipes, so the book starts with the one chapter it was given, a recipe in
 * two categories stays one recipe, and it all survives a reload.
 */
test("recipes filtered by category move together into a new chapter and stay there", async ({ page }) => {
  await openOrganizer(page, undefined, [
    recipe("r1", "Minestrone", { tags: ["Soups", "Weeknight"], category: "Soups, Weeknight" }),
    recipe("r2", "Banana Bread", { tags: ["Baking"], category: "Baking" }),
    recipe("r3", "Leek Soup", { tags: ["Soups"], category: "Soups" }),
    recipe("r4", "Plain Toast"),
  ]);
  const tiles = page.locator("[data-rail-recipe]:visible");
  const chapters = page.getByRole("textbox", { name: "Chapter name" });
  await expect(chapters).toHaveCount(1);
  const filterBy = async (name: RegExp) => {
    await page.getByRole("button", { name: /^Filter recipes/ }).click();
    await page.getByRole("menuitemcheckbox", { name }).click();
    await page.keyboard.press("Escape");
  };
  await filterBy(/^Soups/);
  await expect(tiles).toHaveCount(2);
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByRole("button", { name: "Select all" }).click();
  await page.getByRole("button", { name: "Move to" }).click();
  await page.getByRole("menuitem", { name: "Add chapter" }).click();

  // The new chapter's name is selected, so typing names it.
  await expect(chapters).toHaveCount(2);
  await expect(page.locator('[data-chapter-name-input]:focus')).toHaveValue("New chapter");
  await page.keyboard.type("Winter soups");
  await page.keyboard.press("Enter");
  const inChapter = async () => {
    const id = await page.locator('[data-chapter-name-input]').evaluateAll(
      (inputs) => inputs.find((input) => (input as HTMLInputElement).value === "Winter soups")?.getAttribute("data-chapter-name-input"),
    );
    return page.locator(`[data-rail-section="${id}"] [data-rail-recipe]`).evaluateAll((els) => els.map((el) => el.getAttribute("data-rail-recipe")));
  };
  await expect.poll(inChapter).toEqual(["r1", "r3"]);

  await page.reload();
  await page.locator(".recipe-page-rail__organize").click();
  await expect(page.locator(".recipe-print-shell--organize-animating")).toHaveCount(0);
  await expect.poll(inChapter).toEqual(["r1", "r3"]);
  await expect(tiles).toHaveCount(4);
  await filterBy(/^Weeknight/);
  await expect(tiles).toHaveCount(1);
});

/* The Move menu stopped at 420px, so a book of a dozen chapters hid the last
 * ones behind a scroll on every move, for anyone filing recipes one by one
 * (experience audit, 2026-12-31). */
test("the Move menu shows every chapter that fits the window, and stays inside it", async ({ page }) => {
  const chapters = Array.from({ length: 30 }, (_, at) => ({ id: `s${at}`, title: `Chapter ${at + 1}`, itemIds: at === 0 ? BOOK.map((item) => item.id) : [] }));
  for (const [height, count] of [[900, 16], [600, 30]] as const) {
    await page.setViewportSize({ width: 1280, height });
    await page.evaluate(() => sessionStorage.clear()).catch(() => undefined);
    await openOrganizer(page, chapters.slice(0, count));
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await page.getByRole("checkbox", { name: /^Select/ }).first().click();
    await page.getByRole("button", { name: "Move to" }).click();
    const menu = page.getByRole("menu", { name: /^Move/ });
    await expect(menu).toBeVisible();
    const { top, bottom, hidden } = await menu.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, hidden: el.scrollHeight - el.clientHeight };
    });
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(height);
    // It scrolls only once it has the whole window.
    if (hidden > 1) expect(bottom - top).toBeGreaterThan(height - 40);
    if (count === 16) expect(hidden).toBeLessThanOrEqual(1);
  }
});

/**
 * Deleting several at once was only on the phone; the desktop's Organize could
 * move a selection but not delete it (experience audit, 2026-12-31).
 */
test("selected recipes are deleted together, after asking, and Undo brings them back", async ({ page }) => {
  await openOrganizer(page);
  const tiles = page.locator("[data-rail-recipe]");
  await expect(tiles).toHaveCount(4);
  // Undo takes a book's first 0.8 s as the book arriving (RESET_QUIET_MS,
  // lib/editHistory.ts), which only a test is quick enough to edit in.
  await page.waitForTimeout(1_000);
  await page.getByRole("button", { name: "Select", exact: true }).click();
  for (const title of ["Banana Bread", "Plain Toast"]) {
    await page.getByRole("checkbox", { name: new RegExp(title) }).click();
  }
  const bar = page.getByRole("group", { name: "Selection" });
  await bar.getByRole("button", { name: "Delete" }).click();
  const ask = page.getByRole("dialog");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(tiles).toHaveCount(4);
  await expect(bar.getByRole("status")).toHaveText("2 selected");

  await bar.getByRole("button", { name: "Delete" }).click();
  await ask.getByRole("button", { name: "Delete recipes" }).click();
  await expect(tiles).toHaveCount(2);
  await expect(bar.getByRole("status")).toHaveText("0 selected");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(tiles).toHaveCount(4);
});

/**
 * Putting recipes in order needed a mouse to drag with (experience audit,
 * 2026-12-31). Option and an arrow moves the focused recipe inside its
 * chapter, keeps the focus on it, and says where it went; the tile's menu
 * does the same. Reading down the list with the arrows alone stays in
 * Organize, which it used to close.
 */
test("recipes are put in order inside a chapter without dragging", async ({ page }) => {
  await openOrganizer(page, [
    { id: "s1", title: "Dinners", itemIds: ["r1", "r2", "r3"] },
    { id: "s2", title: "Snacks", itemIds: ["r4"] },
  ]);
  const inOrder = async (id: string, titles: string[]) =>
    expect(page.locator(`[data-rail-section="${id}"] [data-rail-recipe] .recipe-page-rail__title`)).toHaveText(titles);
  const tile = (title: string) => page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name: title }).first();
  const said = page.locator("[data-announcer]");

  await tile("Lemon Chicken").focus();
  await page.keyboard.press("ArrowDown");
  await expect(tile("Banana Bread")).toBeFocused();
  await expect(page.locator(".recipe-organize-bar")).toBeVisible();

  await page.keyboard.press("Alt+ArrowDown");
  await inOrder("s1", ["Lemon Chicken", "Oregano Potatoes", "Banana Bread"]);
  await expect(said).toContainText("3 of 3 in Dinners");
  await expect(tile("Banana Bread")).toBeFocused();
  // The end of the chapter: said, and nothing crosses into the next one.
  await page.keyboard.press("Alt+ArrowDown");
  await inOrder("s1", ["Lemon Chicken", "Oregano Potatoes", "Banana Bread"]);
  await inOrder("s2", ["Plain Toast"]);
  await expect(said).toContainText("already last");
  // Pressed again without looking for the recipe first.
  await page.keyboard.press("Alt+ArrowUp");
  await page.keyboard.press("Alt+ArrowUp");
  await inOrder("s1", ["Banana Bread", "Lemon Chicken", "Oregano Potatoes"]);
  await expect(tile("Banana Bread")).toBeFocused();

  await tile("Banana Bread").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move later" }).click();
  await inOrder("s1", ["Lemon Chicken", "Banana Bread", "Oregano Potatoes"]);
});
