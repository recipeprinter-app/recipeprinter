// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { RecipeCardFace } from "@/components/RecipeCardPrint";
import { ingredientText } from "@/lib/ingredientText";
import { type RecipeCardInlineEdit } from "@/lib/recipeCardLayout";
import { useRecipeInlineEditor } from "@/lib/useRecipeInlineEditor";
import type { QueueItem, Recipe } from "@/types/recipe";

// A cook wanted "WET" at the top of the right column, so they tried to put
// blank lines above it (replay, 2026-12-24). Every blank line vanished when
// they left it, so they typed "f", then bold spaces (which printed as
// "** **"), then dashes, and the dashes were still there at Print.
//
// The rule: a blank line put between two lines stays, as space, with no
// bullet or number, and takes no number from the lines after it. A line
// that is emptied is still deleted, Backspace takes a blank line away, and
// the empty rows older recipes already hold still draw nothing.

afterEach(cleanup);

let saved: Recipe;
let editor: RecipeCardInlineEdit | undefined;

function Card({ recipe }: { recipe: Recipe }) {
  const [items, setItems] = useState<QueueItem[]>([
    { id: "r1", method: "manual", source: "test", status: "ready", title: recipe.title, addedAt: 0, recipe },
  ]);
  const item = items[0];
  saved = item.recipe!;
  const { activeInlineEdit } = useRecipeInlineEditor({
    items,
    updateRecipe: (_id, next) => setItems([{ ...item, recipe: next }]),
    activeRecipeId: item.id,
    activeRecipeItem: item,
  });
  editor = activeInlineEdit;
  return (
    <RecipeCardFace
      recipe={saved}
      ingredients={saved.ingredients}
      instructions={saved.instructions}
      side="front"
      showHeader
      layout="standard"
      hasBackFace={false}
      template="classic"
      inlineEdit={activeInlineEdit}
    />
  );
}

const LISTS = [
  { name: "ingredients", selector: ".recipe-card__ingredients li", label: "Ingredient" },
  { name: "steps", selector: ".recipe-card__method li", label: "Step" },
] as const;

const recipeOf = (lines: string[]): Recipe => ({
  title: "Scones",
  ingredients: lines.map((raw) => ({ raw })),
  instructions: lines.map((text, i) => ({ step: i + 1, text })),
});

describe.each(LISTS)("a blank line in the $name", ({ name, selector, label }) => {
  const lines = () => (name === "ingredients" ? saved.ingredients.map(ingredientText) : saved.instructions.map((s) => s.text));
  const setup = (recipe: Recipe) => {
    const { container } = render(<Card recipe={recipe} />);
    const rows = () => [...container.querySelectorAll<HTMLElement>(selector)];
    const field = () => container.querySelector<HTMLElement>(`[role="textbox"][aria-label="${label}"]`);
    /** Opens a line; the caret lands at its end. */
    const open = (i: number) => {
      fireEvent.click(rows()[i]);
      return field()!;
    };
    return { container, rows, field, open };
  };
  const spaces = (rows: HTMLElement[]) => rows.map((row) => row.classList.contains("recipe-card__editable-line--space"));

  it("stays when Enter makes it between two lines, and the lines after keep their numbers", () => {
    const { rows, field, open } = setup(recipeOf(["Zest", "WET"]));
    fireEvent.keyDown(open(0), { key: "Enter" });
    fireEvent.blur(field()!);
    expect(field()).toBeNull();
    expect(lines().map((line) => line.trim())).toEqual(["Zest", "", "WET"]);
    expect(spaces(rows())).toEqual([false, true, false]);
    if (name === "steps") expect(rows()[2].querySelector(".recipe-card__step-number")?.textContent).toBe("2");
  });

  it("stays for every Enter pressed, and becomes a line when typed in", () => {
    const { rows, field, open } = setup(recipeOf(["Zest", "WET"]));
    fireEvent.keyDown(open(0), { key: "Enter" });
    fireEvent.keyDown(field()!, { key: "Enter" });
    fireEvent.blur(field()!);
    expect(spaces(rows())).toEqual([false, true, true, false]);
    const reopened = open(1);
    reopened.textContent = "Cranberries";
    fireEvent.blur(reopened);
    expect(lines().map((line) => line.trim())).toEqual(["Zest", "Cranberries", "", "WET"]);
  });

  it("isn't left behind at the end of the list", () => {
    const { field, open } = setup(recipeOf(["Zest", "WET"]));
    fireEvent.keyDown(open(1), { key: "Enter" });
    fireEvent.keyDown(field()!, { key: "Enter" });
    fireEvent.blur(field()!);
    expect(lines()).toEqual(["Zest", "WET"]);
  });

  it("goes with Backspace, which moves to the line above", () => {
    const { rows, field, open } = setup(recipeOf(["Zest", "WET"]));
    fireEvent.keyDown(open(0), { key: "Enter" });
    fireEvent.keyDown(field()!, { key: "Backspace" });
    expect(lines()).toEqual(["Zest", "WET"]);
    expect(rows()[0].contains(field())).toBe(true);
  });

  it("isn't used up by Add below on the line above it", () => {
    const { field, open } = setup(recipeOf(["Zest", " ", "WET"]));
    open(0);
    act(() => (name === "ingredients" ? editor!.onInsertIngredient(1) : editor!.onInsertStep(1)));
    field()!.textContent = "Salt";
    fireEvent.blur(field()!);
    expect(lines().map((line) => line.trim())).toEqual(["Zest", "Salt", "", "WET"]);
  });

  it("is kept for a line holding only spaces, bold ones saved before included", () => {
    const { rows } = setup(recipeOf(["Zest", "** **", " ", "WET"]));
    expect(spaces(rows())).toEqual([false, true, true, false]);
    expect(rows().some((row) => row.textContent?.includes("*"))).toBe(false);
  });

  it("isn't made by emptying a line, which still deletes it", () => {
    const { field, open } = setup(recipeOf(["Zest", "Salt", "WET"]));
    open(1).textContent = "";
    fireEvent.blur(field()!);
    expect(lines()).toEqual(["Zest", "WET"]);
  });

  it("isn't drawn for the empty rows older recipes hold", () => {
    const { rows } = setup(recipeOf(["Zest", "", "WET"]));
    expect(rows()).toHaveLength(2);
  });
});
