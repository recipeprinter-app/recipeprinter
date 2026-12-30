import type { Recipe } from "@/types/recipe";

/**
 * The categories a cook filed a recipe under, and nothing a website guessed.
 *
 * Two places hold them. `tags` is the list as it was imported (Paprika's
 * categories, the cook's own tags in CookPilot): each name whole, never
 * printed. `category` is the one line that prints, which an import fills with
 * the same names joined up and the cook can type over. Books saved before
 * `tags` was kept on the device have only the line.
 *
 * Read together: every imported name, plus anything typed into the line that
 * isn't one of them. So trimming the printed line never loses a category, and
 * a category typed by hand can be found by.
 *
 * Categories only ever help find recipes. Nothing here makes or changes a
 * chapter.
 */
export function recipeCategories(recipe: Pick<Recipe, "tags" | "category"> | undefined): string[] {
  if (!recipe) return [];
  const imported = (recipe.tags ?? []).map((name) => name.trim()).filter(Boolean);
  // An imported name can hold a comma ("Breads, Rolls & Buns"), so those come
  // out of the line whole before the rest of it is split.
  let line = `, ${(recipe.category ?? "").split(",").map((part) => part.trim()).filter(Boolean).join(", ")}, `;
  for (const name of [...imported].sort((a, b) => b.length - a.length)) line = line.replace(`, ${name}, `, ", ");
  const typed = line.split(",").map((part) => part.trim()).filter(Boolean);

  const seen = new Set<string>();
  return [...imported, ...typed].filter((name) => {
    const key = categoryKey(name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** What makes two names one category: "soups" typed on one recipe and "Soups"
    imported on another are the same filter. */
export function categoryKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export interface BookCategory {
  key: string;
  name: string;
  /** Recipes in it. One in two categories counts in both. */
  count: number;
}

/** Every category in a book, A to Z. Empty when no recipe has one, which is
    when the organizer shows no category filter at all. */
export function bookCategories(recipes: Iterable<Pick<Recipe, "tags" | "category"> | undefined>): BookCategory[] {
  const found = new Map<string, BookCategory>();
  for (const recipe of recipes) {
    for (const name of recipeCategories(recipe)) {
      const key = categoryKey(name);
      const category = found.get(key);
      if (category) category.count += 1;
      else found.set(key, { key, name, count: 1 });
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
}

/** In any of the chosen categories; every recipe when none is chosen. */
export function inCategories(recipe: Pick<Recipe, "tags" | "category"> | undefined, keys: readonly string[]): boolean {
  return keys.length === 0 || recipeCategories(recipe).some((name) => keys.includes(categoryKey(name)));
}
