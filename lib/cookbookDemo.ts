/**
 * The homepage Cookbook tab's demo (Amelia, 2026-12-11): the real cookbook
 * designer, recorded as a Studio member on a sample book of our own photos,
 * at a cook's pace, with one camera move, in on the finished
 * spread. Everything on screen is the app as it drew itself. Remade
 * 2026-12-27: the first one stuttered, flashed between screens and zoomed on
 * every click (Amelia: "very ai and glitchy").
 * tools/cookbook-demo/ records and composes it, so it can be made again when
 * the designer changes.
 *
 * It plays only when asked (Amelia, 2026-12-11: a tool, not a landing page).
 * Until then, and again once it ends, the player shows its last frame: a
 * finished spread, close in, its editing marks faded away. While it plays, a caption over its corner names each beat;
 * the titles are page text, never in the video. One cut, the desktop
 * designer, for every screen.
 */
export type CookbookDemoBeat = "import" | "chapters" | "customize" | "done";

/**
 * The titles, page text beside the video rather than burned into it, so they
 * can be reworded or translated without recording again. Short and plain:
 * what the visitor is watching happen (docs/voice.md). The finished spread
 * at the end needs no caption.
 */
export const COOKBOOK_DEMO_TITLES: Record<Exclude<CookbookDemoBeat, "done">, string> = {
  import: "Import recipes from anywhere",
  chapters: "Organize with chapters",
  customize: "Customize everything",
};

/** When each beat starts, in seconds, as compose.mjs prints them. */
const BEATS: readonly (readonly [CookbookDemoBeat, number])[] = [
  ["import", 0],
  ["chapters", 4.8],
  ["customize", 8.4],
  // The finished spread.
  ["done", 12.1],
];

export const COOKBOOK_DEMO = {
  src: "/videos/cookbook-designer.mp4",
  /** The last frame: the player's picture before it plays and after. */
  poster: "/videos/cookbook-designer-end.jpg",
  /** The same picture, for BookDesigner until it reads `poster`. */
  start: "/videos/cookbook-designer-end.jpg",
  width: 1440,
  height: 900,
};

/** The beat playing at `seconds` in: the last one started. */
export function cookbookDemoBeatAt(seconds: number): CookbookDemoBeat {
  let current = BEATS[0][0];
  for (const [beat, at] of BEATS) if (seconds >= at) current = beat;
  return current;
}

let posterRequested = false;

/**
 * Fetch the poster before the tab is opened, the way the photo it replaced
 * was: the tab is client state, so nothing on it exists until it is tapped.
 * Only the poster (about 100 KB). The video itself is fetched only when
 * someone presses play.
 */
export function preloadCookbookDemo() {
  if (posterRequested || typeof window === "undefined") return;
  posterRequested = true;
  const img = new window.Image();
  img.src = COOKBOOK_DEMO.poster;
  img.decode?.().catch(() => undefined);
}
