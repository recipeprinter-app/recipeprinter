// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useQueue } from "@/lib/queue";
import type { QueueItem, Recipe } from "@/types/recipe";

/* Clicking into a line and out again saves it back as it was. That counted as
 * an edit: Undo lit up and did nothing when pressed, and the project saved
 * again (experience audit, 2026-12-31). */
const recipe: Recipe = { title: "Soup", ingredients: [{ raw: "1 onion" }], instructions: [{ step: 1, text: "Boil." }] };
const item = { id: "a", method: "text", source: "Pasted", status: "ready", title: "Soup", addedAt: 1, recipe } as QueueItem;

describe("a recipe saved back unchanged", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("is not an edit, however its empty fields are written, and a real change still is", () => {
    const { result } = renderHook(() => useQueue());
    act(() => result.current.replaceAll([item]));
    const before = result.current.items;
    for (const same of [recipe, { ...recipe }, { ...recipe, note: undefined, language: undefined }, structuredClone(recipe)]) {
      act(() => result.current.updateRecipe("a", same));
      expect(result.current.items).toBe(before);
    }
    act(() => result.current.updateRecipe("a", { ...recipe, ingredients: [{ raw: "2 onions" }] }));
    expect(result.current.items[0]!.recipe!.ingredients[0]!.raw).toBe("2 onions");
  });
});
