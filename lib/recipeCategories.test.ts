import { describe, expect, it } from "vitest";
import { matchesOrganizeView, type OrganizeRecipeContext } from "@/lib/organizeFilter";
import { adaptPaprikaRecipe } from "@/lib/paprikaImport";
import { printableQueueItem } from "@/lib/printableRecipe";
import { bookCategories, inCategories, recipeCategories } from "@/lib/recipeCategories";
import { moveItemsInMeta, type ProjectMeta } from "@/lib/project";
import { combineConflictingBooks, type BookState } from "@/lib/book/conflictMerge";
import { fieldPrints, mergeLinked } from "@/lib/linkedRecipes";
import type { QueueItem, Recipe } from "@/types/recipe";

const paprika = (categories: string[] | undefined, name = "Soup") =>
  adaptPaprikaRecipe({ name, ingredients: "1 onion", directions: "Cook it.", categories })!;

const item = (id: string, recipe: Recipe): QueueItem => ({
  id,
  method: "paprika",
  source: "Paprika",
  status: "ready",
  title: recipe.title,
  recipe,
  addedAt: 0,
});
/** What a reload gives back: the device's copy, through JSON. */
const reloaded = (entry: QueueItem): QueueItem => JSON.parse(JSON.stringify(printableQueueItem(entry)));

describe("a recipe's categories", () => {
  // Storing a recipe on the device dropped the imported list and kept only the
  // printed line, so a name with a comma split in two and trimming the line on
  // the page lost the category for good.
  it("keeps every imported category through a reload and an edit to the printed line", () => {
    const categories = ["Soups", "Breads, Rolls & Buns", "Weeknight"];
    const stored = reloaded(item("a", paprika(categories)));
    expect(recipeCategories(stored.recipe)).toEqual(categories);
    for (const line of ["Soups", undefined, " "]) {
      const edited = reloaded({ ...stored, recipe: { ...stored.recipe!, category: line } });
      expect(recipeCategories(edited.recipe), `line: ${line}`).toEqual(categories);
    }
  });

  it.each<[string, Pick<Recipe, "tags" | "category">, string[]]>([
    ["a book saved with only the printed line", { category: "Soups, Weeknight" }, ["Soups", "Weeknight"]],
    ["one typed by hand", { category: "Side Dishes" }, ["Side Dishes"]],
    ["one typed after the imported ones", { tags: ["Soups"], category: "Soups, Holiday" }, ["Soups", "Holiday"]],
    ["the same name in another case", { tags: ["Soups"], category: "soups" }, ["Soups"]],
    ["tags with no printed line (CookPilot)", { tags: ["Dinner", " "] }, ["Dinner"]],
    ["none", { category: " , " }, []],
  ])("reads %s", (_label, recipe, expected) => {
    expect(recipeCategories(recipe)).toEqual(expected);
  });

  it("lists a book's categories A to Z, once each, and none when there are none", () => {
    const book = [paprika(["Soups", "Weeknight"]), { category: "soups" }, paprika(["Desserts"]), paprika(undefined)];
    expect(bookCategories(book)).toEqual([
      { key: "desserts", name: "Desserts", count: 1 },
      { key: "soups", name: "Soups", count: 2 },
      { key: "weeknight", name: "Weeknight", count: 1 },
    ]);
    expect(bookCategories([paprika(undefined), undefined])).toEqual([]);
  });
});

describe("filtering the organizer by category", () => {
  const context = (recipe: Recipe): OrganizeRecipeContext => ({ item: item(recipe.title, recipe), chapterTitle: "", pageCount: 1 });
  const soup = context(paprika(["Soups", "Weeknight"], "Minestrone"));
  const cake = context({ ...paprika(["Desserts"], "Carrot Cake"), image: "cake.jpg" });
  const plain = context(paprika(undefined, "Toast"));
  const shown = (view: Parameters<typeof matchesOrganizeView>[0]) =>
    [soup, cake, plain].filter((each) => matchesOrganizeView(view, each)).map((each) => each.item.id);

  it("shows recipes in any chosen category, narrowed by the search and the other filters", () => {
    expect(shown({ query: "", filters: [], categories: [] })).toEqual(["Minestrone", "Carrot Cake", "Toast"]);
    expect(shown({ query: "", filters: [], categories: ["weeknight"] })).toEqual(["Minestrone"]);
    // In both chosen categories, and still one recipe.
    expect(shown({ query: "", filters: [], categories: ["soups", "weeknight"] })).toEqual(["Minestrone"]);
    expect(shown({ query: "", filters: [], categories: ["soups", "desserts"] })).toEqual(["Minestrone", "Carrot Cake"]);
    expect(shown({ query: "", filters: ["no-photo"], categories: ["soups", "desserts"] })).toEqual(["Minestrone"]);
    expect(shown({ query: "carrot", filters: [], categories: ["soups"] })).toEqual([]);
  });
});

describe("categories and the rest of the book", () => {
  it("moving recipes changes the chapters only: nothing duplicated, no category touched", () => {
    const items = [item("a", paprika(["Soups", "Weeknight"])), item("b", paprika(["Soups"])), item("c", paprika(["Desserts"]))];
    const before = structuredClone(items);
    const meta = { sections: [{ id: "s1", title: "All", itemIds: ["a", "b", "c"] }, { id: "s2", title: "New", itemIds: [] }] } as unknown as ProjectMeta;
    const inEither = items.filter((each) => inCategories(each.recipe, ["soups", "weeknight"])).map((each) => each.id);
    const moved = moveItemsInMeta(meta, inEither, "s2", 0);
    expect(moved.sections.map((section) => section.itemIds)).toEqual([["c"], ["a", "b"]]);
    expect(items).toEqual(before);
  });

  // Copies stored before the list was kept lack it. That is not an edit: it
  // must not make an untouched recipe clash with one edited in another tab, or
  // offer a linked project a change nobody can see.
  it("a copy without its imported list is not an edited recipe, and gets the list back", () => {
    const whole = item("a", paprika(["Soups", "Weeknight"]));
    const { tags: _tags, ...bare } = whole.recipe!;
    const old: QueueItem = { ...whole, recipe: bare };
    const book = (entry: QueueItem): BookState => ({
      items: [entry],
      meta: { sections: [{ id: "s1", itemIds: ["a"] }] } as unknown as ProjectMeta,
      layout: {},
    });
    const edited: QueueItem = { ...whole, recipe: { ...whole.recipe!, servings: "6" } };
    const oldEdited: QueueItem = { ...old, recipe: { ...bare, servings: "6" } };
    for (const [label, here, there] of [["old here", old, edited], ["old there", whole, oldEdited]] as const) {
      const outcome = combineConflictingBooks({ base: book(whole), here: book(here), there: book(there) });
      expect(outcome.kind, label).toBe("combined");
      if (outcome.kind === "combined") {
        expect(outcome.book.items[0]!.recipe, label).toMatchObject({ servings: "6", tags: ["Soups", "Weeknight"] });
      }
    }
    expect(mergeLinked(whole.recipe!, fieldPrints(whole.recipe!), bare)).toMatchObject({ fromRemote: {}, pushes: false });
    expect(mergeLinked(bare, fieldPrints(whole.recipe!), whole.recipe!)).toMatchObject({ fromRemote: {}, pushes: false, recipe: { tags: ["Soups", "Weeknight"] } });
  });
});
