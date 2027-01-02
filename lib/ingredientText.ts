import type { Recipe } from "@/types/recipe";

/** An ingredient as one line. On its own, so a page that only reads recipes doesn't
    load the card layout (lib/recipeCardLayout.ts) for it. */
export function ingredientText(ing: Recipe["ingredients"][number]): string {
  if (ing.raw) return ing.raw;
  const amount = [ing.amount, ing.unit].filter(Boolean).join(" ");
  return [amount, ing.name].filter(Boolean).join(" ") + (ing.note ? `, ${ing.note}` : "");
}
