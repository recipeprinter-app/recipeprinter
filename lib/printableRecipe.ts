import type { QueueItem, Recipe } from "@/types/recipe";

/*
 * What this device stores of a recipe: everything that prints or can be edited,
 * the categories it was imported with, and none of the rest an import brings
 * (nutrition, the author). The queue
 * (lib/queue) stores and reads its recipes through this, so two copies of a
 * recipe can only be compared in this form (lib/book/conflictMerge). A field
 * left out here is lost at the cook's next edit: lib/recipeFieldsKept.test.ts.
 */

export function printableRecipe(recipe: Recipe): Recipe {
  return {
    title: recipe.title || "Untitled recipe",
    // Only while set: an emptied title stays deleted through every later edit.
    ...(recipe.titleRemoved ? { titleRemoved: true } : {}),
    description: recipe.description,
    note: recipe.note,
    image: recipe.image,
    // The cook's own photo choice (see `Recipe.imageChosen`): dropping it here
    // made a photo picked in a book of the cook's own photos read as a
    // website's, and vanish from the page.
    imageChosen: recipe.imageChosen,
    // Whose photo it is. Without it, a website's photo in a Paprika import
    // turned up in a book of the cook's own photos after the first edit or
    // reload (until 2026-12-31).
    ...(recipe.imageFromWebsite ? { imageFromWebsite: true } : {}),
    sourceUrl: recipe.sourceUrl,
    sourceName: recipe.sourceName,
    language: recipe.language,
    prepTime: recipe.prepTime,
    cookTime: recipe.cookTime,
    totalTime: recipe.totalTime,
    servings: recipe.servings,
    yield: recipe.yield,
    ovenTemp: recipe.ovenTemp,
    ingredients: recipe.ingredients,
    instructions: recipe.instructions,
    ingredientsHeading: recipe.ingredientsHeading,
    stepsHeading: recipe.stepsHeading,
    notesHeading: recipe.notesHeading,
    ingredientList: recipe.ingredientList,
    stepList: recipe.stepList,
    noteList: recipe.noteList,
    labels: recipe.labels,
    contributor: recipe.contributor,
    contributedBy: recipe.contributedBy,
    category: recipe.category,
    // The imported categories, each name whole (lib/recipeCategories). Only
    // the joined line above was kept before 2026-12-29, which can't be split
    // back when a name has a comma, and goes when the cook trims it.
    ...(recipe.tags?.length ? { tags: recipe.tags } : {}),
  };
}

export function printableQueueItem(item: QueueItem): QueueItem {
  if (!item.recipe) return item;
  const recipe = printableRecipe(item.recipe);
  return {
    ...item,
    title: recipe.title || "Untitled recipe",
    recipe,
  };
}
