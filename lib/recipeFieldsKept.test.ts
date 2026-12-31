import { describe, expect, it } from "vitest";
import { stripUndefined } from "@/lib/firebase/stripUndefined";
import { applyRemoteFields, fieldPrints, mergeLinked, storedRecipe } from "@/lib/linkedRecipes";
import { printableQueueItem } from "@/lib/printableRecipe";
import { assemblePrintProject, slimIngredients } from "@/lib/printProjects";
import type { PrintProject, QueueItem, Recipe } from "@/types/recipe";

/* docs/product-principles.md: nothing a recipe says is dropped in silence.
 *
 * What a tab keeps of a recipe is a list written by hand (lib/printableRecipe),
 * and every edit and reload goes through it, so a field missing from the list
 * works until the cook touches the recipe and is then gone. `imageChosen` and
 * the imported categories were each lost that way, and so was
 * `imageFromWebsite`, which this test found (2026-12-31).
 *
 * The recipe below is typed to need every field, so adding one to `Recipe`
 * fails `npm run verify` until it is either kept or named in NotKept. */

/** What an import brings that is never printed, edited or read again. */
type NotKept = "nutrition" | "cuisine" | "course" | "author" | "datePublished";
/** Never on a cook's own recipe at rest: taken off before it lands, and the
    gift card's face, which is printed straight from its own page. */
type Passing = "completeness" | "giftCard";

const recipe: Required<Omit<Recipe, NotKept | Passing>> = {
  title: "Pan rolls",
  titleRemoved: true,
  description: "From the website",
  note: "Double it",
  image: "https://example.com/rolls.jpg",
  imageChosen: true,
  imageFromWebsite: true,
  sourceUrl: "https://example.com/rolls",
  sourceName: "Example Kitchen",
  language: "en",
  prepTime: "20 min",
  cookTime: "25 min",
  totalTime: "2 hr",
  servings: "4-6",
  yield: "12 rolls",
  ovenTemp: "350°F",
  ingredients: [
    { raw: "2-3 cups flour", section: "Dough" },
    { amount: "1", unit: "tbsp", name: "butter", note: "soft", section: "Topping" },
  ],
  instructions: [{ step: 1, text: "Knead, then rest 1 hour.", section: "Dough" }],
  ingredientsHeading: "You need",
  stepsHeading: "Method",
  notesHeading: "",
  ingredientList: "number",
  stepList: "none",
  noteList: "bullet",
  labels: { servings: "Makes", time: "" },
  tags: ["Breads, rolls", "Holidays"],
  contributor: "Aunt Carroll",
  contributedBy: "Ruth",
  category: "Breads",
};

const item: QueueItem = { id: "r1", method: "paprika", source: "Paprika", status: "ready", title: recipe.title, addedAt: 1, recipe };
const asStored = <T,>(value: T): T => JSON.parse(JSON.stringify(stripUndefined(value))) as T;

describe("every field of a recipe is kept", () => {
  it("through an edit and a reload", () => {
    expect(asStored(printableQueueItem(printableQueueItem(item))).recipe).toEqual(recipe);
  });

  it("through a save to the account and back into a tab", () => {
    const saved = asStored(
      slimIngredients(
        assemblePrintProject({ id: "p1", ownerUid: "u1", sections: [{ id: "s1", items: [item] }], settings: {} as PrintProject["settings"] }),
      ),
    );
    expect(asStored(printableQueueItem(saved.sections[0]!.items[0]!)).recipe).toEqual(recipe);
  });

  it("in the copy shared between recipe cards and a cookbook", () => {
    expect(asStored(storedRecipe(recipe))).toEqual(recipe);
    // A change made to any one field on the other copy arrives. Categories are
    // never edited, so they are the one thing not offered.
    const before: Recipe = { title: "Rolls", ingredients: [], instructions: [] };
    const merge = mergeLinked(before, fieldPrints(before), recipe);
    const { tags: _tags, ...offered } = recipe;
    expect(asStored(applyRemoteFields(before, merge.fromRemote))).toEqual(offered);
  });
});
