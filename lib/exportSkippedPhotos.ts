import { photoFailedOnScreen } from "@/lib/imageFailure";
import type { PageSheet, SheetSlot } from "@/lib/usePrintSheets";
import type { CoverConfig, PrintProject, SlotPhotoMode } from "@/types/recipe";

/**
 * A card deck with the photos the renderer could not load taken off their
 * recipes, and the titles of the recipes that lost one.
 *
 * A recipe card imported from a website hotlinks that website's photo. Some
 * sites answer our renderer (a server) with a bot challenge instead of the
 * picture while the cook's own browser sees it fine, so retrying never helps.
 * A card download then has two honest answers: no file, or the cards with that
 * recipe drawn the way any recipe without a photo is drawn. Cards take the
 * second (see `skipUnavailablePhotos`). A cookbook does too for a photo that
 * never left the cook's browser (`cookbookSkippedPhotosMessage`): refusing
 * left a 248-photo book unexportable over five of them (2026-12-17).
 *
 * The photo comes off the recipe before layout, not off the page after it, so
 * the card is measured and laid out as a photo-less card rather than keeping
 * an empty hole where the photo was.
 */
export function withoutUnavailablePhotos(
  project: PrintProject,
  unavailable: ReadonlySet<string>,
): { project: PrintProject; skippedTitles: string[] } {
  const skippedTitles: string[] = [];
  const sections = project.sections.map((section) => ({
    ...section,
    items: section.items.map((item) => {
      const image = item.recipe?.image;
      if (!item.recipe || !image || !unavailable.has(image)) return item;
      skippedTitles.push(item.recipe.title?.trim() || "Untitled recipe");
      return { ...item, recipe: { ...item.recipe, image: undefined } };
    }),
  }));
  return { project: { ...project, sections }, skippedTitles };
}

/** Every distinct photo a card deck draws. */
export function cardPhotoUrls(project: PrintProject): string[] {
  const urls = project.sections.flatMap((section) =>
    section.items.map((item) => item.recipe?.image).filter((image): image is string => Boolean(image)),
  );
  return Array.from(new Set(urls));
}

function coverPhotos(cover: CoverConfig): (string | undefined)[] {
  if (cover.pageType) return cover.pageType === "image" ? [cover.pageImageUrl] : [];
  if (cover.layout === "typographic") return [];
  const collage = cover.layout !== "photo" && cover.gridImages?.some(Boolean);
  return collage ? cover.gridImages! : [cover.imageUrl];
}

function slotPhotos(mode: SlotPhotoMode, photo?: string, grid?: string[]): (string | undefined)[] {
  return mode === "photo" ? [photo] : mode === "grid" ? (grid ?? []) : [];
}

function photosIn(slot: SheetSlot): (string | undefined)[] {
  switch (slot.kind) {
    case "recipe":
      return slot.showPhoto && !slot.hidePhoto ? [slot.recipe.image] : [];
    case "image":
      return [slot.imageUrl];
    case "divider":
      return slotPhotos(slot.cardPhotoMode, slot.cardPhotoUrl, slot.cardGridImages);
    case "section-photo":
      return slotPhotos(slot.mode, slot.photoUrl, slot.gridImages);
    case "cover":
      return coverPhotos(slot.cover);
    case "blank":
      return slot.pageContent ? coverPhotos(slot.pageContent as CoverConfig) : [];
    default:
      return [];
  }
}

/**
 * The photos the cook can see on their pages, each with the recipes it belongs
 * to (none for a cover or a chapter).
 *
 * A download is only missing a photo if the pages showed one. A recipe keeps
 * its photo while photos are switched off, and a website that refuses our
 * renderer often refuses the browser too, so a cook with no photo on the page
 * was told theirs was left out (Amelia, 2026-12-27).
 */
function photosOnPages(sheets: readonly PageSheet[]): Map<string, Set<string>> {
  const shown = new Map<string, Set<string>>();
  for (const slot of sheets.flatMap((sheet) => sheet.slots)) {
    if (!slot) continue;
    const title = slot.kind === "recipe" ? slot.recipe.title : slot.kind === "image" ? slot.label : null;
    for (const url of photosIn(slot)) {
      if (!url || photoFailedOnScreen(url)) continue;
      const titles = shown.get(url) ?? new Set<string>();
      if (title !== null) titles.add(title?.trim() || "Untitled recipe");
      shown.set(url, titles);
    }
  }
  return shown;
}

/** Of the recipes a card download left the photo off, the ones whose photo is on the pages. */
export function skippedPhotosOnPages(titles: readonly string[], sheets: readonly PageSheet[]): string[] {
  const shown = Array.from(photosOnPages(sheets).values()).flatMap((names) => Array.from(names));
  // The route cuts a long title short.
  return titles.filter((title) => shown.some((name) => name.startsWith(title)));
}

/** The same for a cookbook, whose photos are known by their links. */
export function cookbookSkippedPhotosOnPages(
  urls: readonly string[],
  sheets: readonly PageSheet[],
): { count: number; recipeTitles: string[] } {
  const skipped = new Set(urls);
  const missing = Array.from(photosOnPages(sheets)).filter(([url]) => skipped.has(url));
  return { count: missing.length, recipeTitles: Array.from(new Set(missing.flatMap(([, titles]) => Array.from(titles)))) };
}

/** Recipe names a message lists before it says "and N more". */
const NAMED_TITLES = 3;

/**
 * What the cook is told when a download left photos off. Not "check your
 * connection": their connection was fine, the website refused our server, and
 * the one thing that changes the result is replacing the photo.
 */
export function skippedPhotosMessage(titles: readonly string[]): string | null {
  if (titles.length === 0) return null;
  if (titles.length === 1) {
    return `"${titles[0]}" downloaded without its photo because its website wouldn't let us load it. Replace the photo to include it.`;
  }
  const named = titles.slice(0, NAMED_TITLES).join(", ");
  const more = titles.length > NAMED_TITLES ? ` and ${titles.length - NAMED_TITLES} more` : "";
  return `${titles.length} cards downloaded without their photos because their websites wouldn't let us load them: ${named}${more}. Replace those photos to include them.`;
}

/**
 * What the cook is told when a cookbook downloaded without photos that could
 * not leave their browser. Names the recipes, since those are what they would
 * fix; art (a cover, a collage) has no name, so it is only counted.
 */
export function cookbookSkippedPhotosMessage(skipped: { count: number; recipeTitles: readonly string[] } | undefined): string | null {
  if (!skipped || skipped.count === 0) return null;
  const titles = skipped.recipeTitles;
  if (titles.length === 0) {
    return skipped.count === 1
      ? "Your cookbook downloaded without one photo we couldn't load. Add it again to include it."
      : `Your cookbook downloaded without ${skipped.count} photos we couldn't load. Add them again to include them.`;
  }
  if (titles.length === 1 && skipped.count === 1) {
    return `"${titles[0]}" is in your cookbook without its photo because we couldn't load it. Add the photo again to include it.`;
  }
  const named = titles.slice(0, NAMED_TITLES).join(", ");
  const more = titles.length > NAMED_TITLES ? ` and ${titles.length - NAMED_TITLES} more` : "";
  return `Your cookbook downloaded without ${skipped.count} photos we couldn't load, including ${titles.length === 1 ? "the one for" : "those for"} ${named}${more}. Add them again to include them.`;
}
