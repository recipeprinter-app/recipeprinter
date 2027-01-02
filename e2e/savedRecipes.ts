import type { Page } from "@playwright/test";
import { untilHydrated } from "./hydrated";

/** Recipes this browser kept from imports made signed out, put there directly:
    the shape lib/localRecipeHistory.ts writes. */
export const KEPT_RECIPES = [
  "Pumpkin Bread", "Tomato Basil Bruschetta", "Margherita Pizza", "Tzatziki Bowls", "Garlic Noodles", "Chunky Guacamole",
  "Fruit Pizza", "Bourbon Chicken", "Nana’s Peanut Butter Cookies", "Weeknight Chili", "Sheet Pan Salmon", "Banana Pancakes",
];
const KEY = "recipeprinter:recipe-history:v1";

export async function keepRecipesHere(page: Page, titles = KEPT_RECIPES) {
  await page.evaluate(
    ([key, names]) =>
      localStorage.setItem(
        key,
        JSON.stringify(
          names.map((title, at) => ({
            id: `kept-${at}`,
            title,
            method: "url",
            source: `https://example.com/${at}`,
            sourceUrl: `https://example.com/${at}`,
            importedAt: Date.now() - at * 1000,
            recipe: {
              title,
              image: at < 8 ? ["/images/pumpkin-bread.jpg", "/images/bruschetta.jpg"][at % 2] : undefined,
              sourceUrl: `https://example.com/${at}`,
              ingredients: [{ raw: "2 cups flour" }, { raw: "1 tsp salt" }],
              instructions: [{ step: 1, text: "Mix." }, { step: 2, text: "Bake until done." }],
            },
          })),
        ),
      ),
    [KEY, titles] as const,
  );
}

/** What this browser keeps now, as stored. */
export const keptHere = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

/** The home page's tab for making a cookbook, where saved recipes are offered. */
export async function chooseCookbookTab(page: Page) {
  const tab = page.getByRole("tab", { name: /cookbook/i }).filter({ visible: true }).first();
  await untilHydrated(tab);
  await tab.click();
}
