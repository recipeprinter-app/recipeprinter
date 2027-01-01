import type { GuestRecipe } from "@/lib/book/guestRecipes";

/**
 * A contributor's unsent recipes (`/c/{token}`), kept so a reload brings them
 * back: they have no account, so this tab is the only copy. With each goes its
 * `submissionKey`, so one that did arrive before the reload is recognized when
 * it is sent again and stored once.
 *
 * Session storage: gone with the tab, never on a shared computer afterwards. It
 * holds about 5 MB, less than a few photos can take, so what doesn't fit goes
 * in this order: the pictures it was read from (it has been read), then the
 * dish's. The words always stay.
 */
const VERSION = 1;
const keyFor = (collectionId: string) => `rp_collection_draft:${collectionId}`;

const withoutPages = (recipe: GuestRecipe): GuestRecipe =>
  recipe.photos.length > 0 ? { ...recipe, photos: [], photosLost: true } : recipe;
const withoutPhotos = (recipe: GuestRecipe): GuestRecipe =>
  recipe.dishPhoto ? { ...withoutPages(recipe), dishPhoto: null, dishCrop: undefined, photosLost: true } : withoutPages(recipe);

export function keepGuestDraft(collectionId: string, recipes: readonly GuestRecipe[]): void {
  try {
    if (recipes.length === 0) {
      window.sessionStorage.removeItem(keyFor(collectionId));
      return;
    }
  } catch {
    return; // No storage: the page itself still has them.
  }
  for (const version of [recipes, recipes.map(withoutPages), recipes.map(withoutPhotos)]) {
    try {
      window.sessionStorage.setItem(keyFor(collectionId), JSON.stringify({ v: VERSION, recipes: version }));
      return;
    } catch {
      // Too big: again with less.
    }
  }
}

export function readGuestDraft(collectionId: string): GuestRecipe[] {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(keyFor(collectionId)) ?? "null") as { v?: unknown; recipes?: unknown } | null;
    if (kept?.v !== VERSION || !Array.isArray(kept.recipes)) return [];
    return (kept.recipes as GuestRecipe[]).filter((recipe) => typeof recipe?.submissionKey === "string" && recipe.form && Array.isArray(recipe.photos));
  } catch {
    return [];
  }
}
