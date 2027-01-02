/**
 * A press on other words while the line being edited is empty.
 *
 * A line left empty goes from the card. Leaving it happens on the way down
 * (the browser moves the focus on `mousedown`), so the words being pressed
 * moved up before the button came up, and the browser made no click of it: the
 * press did nothing. The emptied line now stays until the click, which takes it
 * away and opens the pressed words together, as "+ Add below" does.
 */
import { FIELD, WORDS } from "@/lib/editableWords";
import { ingredientText } from "@/lib/ingredientText";
import { type RecipeCardEditTarget } from "@/lib/recipeCardLayout";
import { noteLines } from "@/lib/noteLines";
import type { Recipe } from "@/types/recipe";

/** Whether this press should leave the open field where it is until the click. */
export function holdsEmptiedLine(pressed: EventTarget | null, field: Element | null): boolean {
  if (!(pressed instanceof Element) || !field?.matches(FIELD)) return false;
  const says = field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.value : field.textContent;
  // A space alone is a blank line the cook wants (lib/blankLines.ts), so it isn't empty.
  if (says) return false;
  const card = field.closest(".recipe-card");
  // A button or link on the card, and a field already open, keep their own ways.
  return Boolean(card?.contains(pressed) && pressed.closest(WORDS) && !pressed.closest(`button, a, ${FIELD}`));
}

const LISTS: Partial<Record<RecipeCardEditTarget["kind"], (recipe: Recipe) => string[]>> = {
  ingredient: (recipe) => recipe.ingredients.map(ingredientText),
  ingredientSection: (recipe) => recipe.ingredients.map(ingredientText),
  step: (recipe) => recipe.instructions.map((step) => step.text),
  instructionSection: (recipe) => recipe.instructions.map((step) => step.text),
  noteLine: (recipe) => noteLines(recipe.note),
  noteSection: (recipe) => noteLines(recipe.note),
};
const listOf = (target: RecipeCardEditTarget) => target.kind.replace(/^instruction/, "step").replace(/(Line|Section)$/, "");

/** Where the pressed words are once `emptied` has gone: the lines after it move up one. */
export function targetAfterEmptied(
  pressed: RecipeCardEditTarget,
  emptied: RecipeCardEditTarget,
  before: Recipe,
  after: Recipe,
): RecipeCardEditTarget {
  const lines = LISTS[pressed.kind];
  if (!lines || !("index" in pressed) || !("index" in emptied) || listOf(pressed) !== listOf(emptied)) return pressed;
  if (pressed.index <= emptied.index || lines(after).length >= lines(before).length) return pressed;
  return { ...pressed, index: pressed.index - 1 };
}
