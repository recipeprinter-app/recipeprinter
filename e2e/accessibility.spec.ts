import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { closeCookbookWalkthrough, openBooksAreBought } from "./workspace";
import { chooseCookbookTab, keepRecipesHere } from "./savedRecipes";

/**
 * What a program can check of WCAG 2.2 AA, on the screens a cook works in, on
 * a computer and a phone: every control has a name a screen reader can say,
 * roles and values are whole, and text stands out from what is behind it. The
 * audit of 2026-12-31 found a photo button with no name, panel dividers with
 * no value, and text below 4.5:1 on the home page and in Organize.
 *
 * It can't tell whether a name is a good one, or an order makes sense: that
 * still takes a keyboard and a person (docs/design-system.md, "Accessibility").
 */
const AXE = readFileSync(createRequire(__filename).resolve("axe-core/axe.min.js"), "utf8");

/**
 * Known, and left for a decision rather than fixed here:
 * - `meta-viewport`: iPhones only, so typing doesn't zoom the page; pinching
 *   still works on the card.
 */
const KNOWN = ["meta-viewport"];
/** The printed page itself: its colours are the theme's, drawn for paper. */
const PAPER = [".recipe-card", ".scaled-page", ".recipe-template-option"];

async function problems(page: Page) {
  await page.evaluate(AXE);
  return page.evaluate(
    async ({ known, paper }) => {
      const axe = (window as unknown as { axe: { run: (context: unknown, options: unknown) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[]; failureSummary: string }> }> }> } }).axe;
      const { violations } = await axe.run(
        { exclude: paper.map((selector) => [selector]) },
        {
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
          rules: Object.fromEntries(known.map((id) => [id, { enabled: false }])),
        },
      );
      return violations.flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.target.join(" ")} (${node.failureSummary.split("\n")[1]?.trim()})`));
    },
    { known: KNOWN, paper: PAPER },
  );
}

/** Asked again while a dialog or panel fades in: its text is faint on the way. */
const clean = (page: Page, screen = "the page") =>
  expect.configure({ soft: true }).poll(() => problems(page), { message: screen, timeout: 10_000 }).toEqual([]);

const recipe = (id: string, title: string) => ({
  id, method: "manual", source: "test", status: "ready", title, addedAt: 0,
  recipe: { title, ingredients: [{ raw: "1 cup flour" }], instructions: [{ step: 1, text: "Mix and bake." }] },
});

async function openBook(page: Page) {
  const book = ["Minestrone", "Banana Bread", "Leek Soup", "Plain Toast"].map((title, at) => recipe(`r${at}`, title));
  await page.addInitScript((items) => {
    if (sessionStorage.getItem("recipeprinter:queue:v1")) return;
    const ids = (JSON.parse(items) as Array<{ id: string }>).map((item) => item.id);
    sessionStorage.setItem("recipeprinter:queue:v1", items);
    sessionStorage.setItem("recipeprinter:print-job:current:v1", JSON.stringify({ ids }));
    sessionStorage.setItem(
      "recipeprinter:project-meta:v1",
      JSON.stringify({ cookbookIntent: true, sections: [
        { id: "s1", title: "Dinners", itemIds: ids.slice(0, 2) },
        { id: "s2", title: "", itemIds: ids.slice(2) },
      ] }),
    );
  }, JSON.stringify(book));
  await page.goto("/print");
  await closeCookbookWalkthrough(page);
}

test.beforeEach(async ({ page }) => {
  await openBooksAreBought(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("the home page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("tablist").first()).toBeVisible();
  await clean(page);
  await keepRecipesHere(page);
  await page.reload();
  await chooseCookbookTab(page);
  await expect(page.getByRole("region", { name: "Pick up where you left off" })).toBeVisible();
  await clean(page, "with saved recipes");
  await page.goto("/projects?view=recipes&choose=all");
  await expect(page.getByRole("button", { name: /^Create cookbook/ })).toBeVisible();
  await clean(page, "My recipes, choosing recipes");
  await page.goto("/projects");
  await page.getByRole("button", { name: /^More actions for/ }).first().click();
  await clean(page, "My recipes, a recipe's menu");
  await page.getByRole("menuitem", { name: "Add to project" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await clean(page, "My recipes, adding to a project");
});

test("a book: its pages, organizing it, and adding to it", async ({ page, isMobile }) => {
  await openBook(page);
  await expect(page.locator(".recipe-page-slide").first()).toBeVisible();
  await clean(page, "the workspace");
  if (isMobile) await page.locator(".recipe-deck-page-count__button").click();
  await page.getByRole("button", { name: "Organize", exact: true }).click();
  await expect(page.getByRole("button", { name: isMobile ? "Done organizing" : "Back to pages" })).toBeVisible();
  await clean(page, "Organize");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await expect(page.getByRole("group", { name: "Selection" })).toBeVisible();
  await clean(page, "Organize, selecting");
  await page.getByRole("button", { name: "Stop selecting" }).click();
  if (isMobile) return;
  await page.getByRole("button", { name: "Back to pages" }).click();
  await page.getByRole("button", { name: /^Add recipes/ }).first().click();
  await expect(page.locator(".recipe-add-dialog")).toBeVisible();
  await clean(page, "Add recipes");
});
