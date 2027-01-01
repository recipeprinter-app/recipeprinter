/** What asks /print for Collect recipes as it opens: `/print?add=collect`, from
    the page about collecting. The new cookbook sends this once it is drawn
    (useCookbookBuild), and the book's Collect recipes opens (useCollect). */
export const OPEN_COLLECT_EVENT = "recipeprinter:open-collect";
export const COLLECT_START_QUERY = "?add=collect";

/** In the organizer's email (CookPilot's recipePrinterCollectionEmailRules.ts):
    `/print?project={id}&review=1` opens that cookbook on what people sent. */
export const REVIEW_PARAM = "review";

export function openCollectOnArrival(): void {
  window.dispatchEvent(new Event(OPEN_COLLECT_EVENT));
}
