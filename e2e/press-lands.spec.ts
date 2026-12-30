import type { Page } from "@playwright/test";
import { strToU8, zlibSync } from "fflate";
import { expect, test } from "./guarded";
import { openBooksAreBought } from "./workspace";

/**
 * One press on a control that looks available does what it says, whatever else
 * the page is doing at that moment (docs/design-system.md, "A press always
 * lands").
 *
 * Every test here presses with a real pointer, once, at a bad moment: the deck
 * gliding, the phone's keyboard closing, a dropped download, the page's
 * JavaScript not here yet. No waiting for the page to settle and no retries:
 * those are how these failures stayed hidden.
 */

const recipe = (id: string, title: string) => ({
  id,
  method: "url",
  source: "example.com",
  status: "ready",
  title,
  recipe: {
    title,
    ingredients: ["2 tbsp olive oil", "1 onion, diced"].map((raw) => ({ raw })),
    instructions: ["Heat the oil.", "Cook the onion."].map((text, i) => ({ step: i + 1, text })),
  },
});

async function openDeck(page: Page, cookbook = false, more: object[] = []) {
  if (cookbook) await openBooksAreBought(page);
  const items = ["Tomato Pasta", "Lemon Cake", "Bean Soup", "Apple Pie", "Corn Bread"].map((title, i) => recipe(`p${i}`, title)).concat(more as never[]);
  const meta = cookbook
    ? { projectId: "press-book", cookbookMode: true, cookbookWelcomeCompleted: true }
    : { projectId: "press-cards" };
  const bytes = zlibSync(strToU8(JSON.stringify({ v: 1, items, meta, settings: null })), { level: 9 });
  await page.goto(`/print?handoff=1#rp=${Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`);
  await expect(page.locator(".recipe-page-rail__item").nth(4)).toBeVisible();
  await expect(page.locator(".recipe-print-shell--measuring")).toHaveCount(0);
}

const railPage = (page: Page, title: string) =>
  page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name: new RegExp(title) });

/** Picks a page in the rail, and resolves with the deck on its way there. */
async function glideTo(page: Page, title: string) {
  // Watching before the press: a glide can be over before a check made after it.
  const gliding = page.waitForFunction(() => document.querySelector("#recipe-page-deck")?.hasAttribute("data-deck-moving"));
  await railPage(page, title).click();
  await gliding;
}
const deckAtRest = (page: Page) =>
  page.waitForFunction(() => !document.querySelector("#recipe-page-deck")?.hasAttribute("data-deck-moving"));

test("a menu stays open while something else on the page moves", async ({ page }) => {
  await openDeck(page);
  const menu = page.getByRole("menu", { name: "Print or download" });

  // The deck still gliding to the page picked in the rail.
  await glideTo(page, "Bean Soup");
  await page.getByRole("button", { name: "More ways to print or download" }).click();
  await deckAtRest(page);
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  // The on-screen keyboard closing, which on Android makes the window taller.
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width, height: height - 250 });
  const addLine = page.getByRole("button", { name: "Add a line" }).filter({ visible: true }).first();
  await addLine.click();
  const lines = page.getByRole("menu", { name: "Recipe details" });
  await expect(lines).toBeVisible();
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(400);
  await expect(lines).toBeVisible();
  // Still beside its button, wherever the taller window put it.
  const [button, box] = [(await addLine.boundingBox())!, (await lines.boundingBox())!];
  expect(Math.abs(box.y - (button.y + button.height))).toBeLessThan(24);
});

test("the deck holds still under a press, then finishes its glide", async ({ page }) => {
  await openDeck(page);
  await page.evaluate(() => {
    const seen: Array<{ target: EventTarget | null; top: number }> = [];
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    const note = (event: Event) => seen.push({ target: event.target, top: document.querySelector("#recipe-page-deck")!.scrollTop });
    window.addEventListener("pointerdown", note, true);
    window.addEventListener("pointerup", note, true);
  });
  const deck = (await page.locator("#recipe-page-deck").boundingBox())!;
  await glideTo(page, "Bean Soup");
  await page.evaluate(() => ((window as unknown as { __seen: unknown[] }).__seen.length = 0));
  await page.mouse.move(deck.x + 6, deck.y + deck.height / 2);
  await page.mouse.down();
  // The frame already on its way to the screen can't be called back.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const held = await page.evaluate(() => document.querySelector("#recipe-page-deck")!.scrollTop);
  await page.waitForTimeout(90); // how long a finger or a mouse button is really down
  await page.mouse.up();
  const press = await page.evaluate(() => {
    const [down, up] = (window as unknown as { __seen: Array<{ target: EventTarget | null; top: number }> }).__seen;
    return { same: down.target === up.target, top: up.top };
  });
  expect(press.same).toBe(true);
  expect(Math.abs(press.top - held)).toBeLessThan(2);
  // And the page the cook asked for still arrives.
  await expect(railPage(page, "Bean Soup")).toHaveAttribute("aria-current", "true");
  await expect
    .poll(async () => {
      const slide = await page.locator(".recipe-page-slide.is-active .recipe-page-scaler").first().boundingBox();
      return slide ? Math.abs(slide.y + slide.height / 2 - (deck.y + deck.height / 2)) : 999;
    })
    .toBeLessThan(40);
});

test("a page pressed in the rail comes back, when the deck has left it for something else", async ({ page }) => {
  await openDeck(page, false, [
    { id: "bad", method: "url", source: "https://example.com/soup", status: "error", title: "Lost Soup", error: "That recipe didn't import" },
  ]);
  const pages = page.getByRole("navigation", { name: "Pages" });
  const deck = (await page.locator("#recipe-page-deck").boundingBox())!;
  const away = async (locator: ReturnType<Page["locator"]>) => {
    const box = await locator.boundingBox();
    return box ? Math.abs(box.y + box.height / 2 - (deck.y + deck.height / 2)) : 9_999;
  };
  const last = page.locator(".recipe-page-slide.is-active .recipe-page-scaler").first();
  const failed = page.locator('[data-failed-import-id="bad"]').first();
  await railPage(page, "Corn Bread").click();
  await expect.poll(() => away(last)).toBeLessThan(60);
  // A failed import isn't one of the pages, so Corn Bread stays the page
  // selected while the deck shows the import instead.
  await pages.getByRole("button", { name: /Couldn.t import/ }).click();
  await expect.poll(() => away(failed)).toBeLessThan(60);
  await railPage(page, "Corn Bread").click();
  await expect.poll(() => away(last)).toBeLessThan(60);
});

test("a second press on a menu's button closes it", async ({ page }) => {
  await openDeck(page, true);
  await railPage(page, "Tomato Pasta").click();
  await deckAtRest(page);
  for (const name of ["Move to another chapter", "Add a line"]) {
    const button = page.getByRole("button", { name }).filter({ visible: true }).first();
    await button.click();
    await expect(page.getByRole("menu")).toHaveCount(1);
    await button.click();
    await page.waitForTimeout(200);
    await expect(page.getByRole("menu"), name).toHaveCount(0);
  }
});

test("Upgrade opens after a dropped download, and says it's on its way", async ({ page }) => {
  await openDeck(page);
  let asked = 0;
  await page.route(/\/_next\/static\/chunks\//, (route) => (asked++ === 0 ? route.abort() : route.continue()));
  await page.getByRole("button", { name: "Upgrade" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Opening" })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(asked).toBeGreaterThan(0);
});

test("a press before the page's JavaScript arrives is answered once it does", async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/chunks\//, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const tab = page.getByRole("tab", { name: /cookbook/i });
  await tab.click();
  release();
  await expect(tab).toHaveAttribute("aria-selected", "true");
});
