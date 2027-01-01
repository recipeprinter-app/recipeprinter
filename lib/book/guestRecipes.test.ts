import { describe, expect, it } from "vitest";
import {
  MAX_GUEST_RECIPES,
  photosToSend,
  readingRecipe,
  readyRecipe,
  roomFor,
  withReadFailed,
  withRecipesRead,
  type GuestRecipe,
} from "@/lib/book/guestRecipes";
import type { Recipe } from "@/types/recipe";

const recipe = (title: string): Recipe => ({ title, ingredients: [{ raw: "flour" }], instructions: [] });
const ready = (n: number): GuestRecipe[] =>
  Array.from({ length: n }, (_, i) => readyRecipe(`r${i}`, `k${i}`, "url", recipe(`R${i}`), []));
let next = 0;
const newKey = () => `new${next++}`;

describe("recipes a contributor is about to send", () => {
  it("puts every recipe a read found in its place, each with a key of its own", () => {
    const list = [...ready(1), readingRecipe("x", "photo", "your photos"), ...ready(3).slice(2)];
    const result = withRecipesRead(list, "x", [recipe("A"), recipe("B")], ["photo"], newKey);
    expect(result.list.map((entry) => entry.form.title)).toEqual(["R0", "A", "B", "R2"]);
    expect(new Set(result.list.map((entry) => entry.submissionKey)).size).toBe(4);
    expect(result.list[1]).toMatchObject({ status: "ready", photos: ["photo"] });
    expect(result.dropped).toBe(0);
  });

  it("never goes past the most that can be sent, and says how many were left out", () => {
    const list = [...ready(MAX_GUEST_RECIPES - 2), readingRecipe("x", "url", "")];
    const result = withRecipesRead(list, "x", ["A", "B", "C", "D"].map(recipe), [], newKey);
    expect(result.list).toHaveLength(MAX_GUEST_RECIPES);
    expect(roomFor(result.list)).toBe(0);
    expect(result.dropped).toBe(2);
  });

  it("sends the dish first, as the recipe's picture, then only the pages that fit", () => {
    expect(photosToSend({ dishPhoto: null, photos: ["page"] })).toEqual(["page"]);
    expect(photosToSend({ dishPhoto: "dish", photos: ["1", "2", "3", "4"] })).toEqual(["dish", "1", "2", "3"]);
    const big = "x".repeat(3_400_000);
    expect(photosToSend({ dishPhoto: "dish", photos: [big, big, big] })).toEqual(["dish", big, big]);
  });

  it("leaves out a recipe removed while it was being read", () => {
    expect(withRecipesRead(ready(1), "gone", [recipe("A")], [], newKey).list).toHaveLength(1);
  });

  it("keeps the photos and pasted text of a read that failed", () => {
    const [entry] = withReadFailed([readingRecipe("x", "text", "")], "x", "why", {
      photos: ["photo"],
      text: "Soup\n\nBoil water\nAdd salt",
    });
    expect(entry).toMatchObject({ status: "ready", read: null, photos: ["photo"], notice: "why" });
    expect(entry!.form).toMatchObject({ title: "Soup", steps: "Boil water\nAdd salt" });
  });

  it("keeps every word of text it couldn't read, and takes only a name for the name", () => {
    const typed = (text: string) => withReadFailed([readingRecipe("x", "text", "")], "x", "why", { text })[0]!.form;
    const sentence = "Pancakes, 2 cups flour, 1 cup milk, mix and fry";
    const long = "Mix the flour and milk ".repeat(20).trim();
    expect(typed(sentence)).toMatchObject({ title: "", steps: sentence });
    expect(typed(long)).toMatchObject({ title: "", steps: long });
    expect(typed(`${long}\nServe`)).toMatchObject({ title: "", steps: `${long}\nServe` });
    expect(typed("Grandma's banana bread")).toMatchObject({ title: "Grandma's banana bread", steps: "" });
  });
});
