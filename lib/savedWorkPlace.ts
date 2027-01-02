import { COOKPILOT_SIGNED_IN_STORAGE_KEY, SAVED_TILES_KEY, localStore } from "@/lib/storage";

/**
 * Room for "Pick up where you left off" on the home page's first paint, so the photo cards
 * under it don't drop when a cook's projects arrive.
 *
 * Kept: how many tiles each tab showed last time ("4,2"), never which. It is
 * about whoever used this browser last: each visit writes it again, and signing
 * out clears it (lib/cookPilotSession). `<html data-saved-tiles="4">`, set here
 * before the page paints, shows that many outlines (`.saved-work--waiting`).
 */
const ATTRIBUTE = "data-saved-tiles";
const MOST = 4;

type Tab = "cards" | "cookbook";

/** Not known yet, for someone signed in: a full row. */
const held = (kept: string | null, signedIn: boolean, tab: Tab): number => {
  const count = kept ? Number(kept.split(",")[tab === "cards" ? 0 : 1]) : signedIn ? MOST : 0;
  return Number.isInteger(count) && count > 0 ? Math.min(count, MOST) : 0;
};

/** The same, in the page's head. Every load opens on Print recipes. */
export function savedTilesInlineScript(): string {
  return `(function(){try{if(location.pathname!=="/")return;var l=window.localStorage,k=l.getItem(${JSON.stringify(SAVED_TILES_KEY)}),n=k?parseInt(k,10):l.getItem(${JSON.stringify(COOKPILOT_SIGNED_IN_STORAGE_KEY)})==="true"?${MOST}:0;if(n>0)document.documentElement.setAttribute(${JSON.stringify(ATTRIBUTE)},String(Math.min(n,${MOST})))}catch(e){}})();`;
}

/** Shows the outlines for `tab`, or none. */
export function holdSavedTiles(tab: Tab): void {
  const count = held(localStore.get(SAVED_TILES_KEY), localStore.get(COOKPILOT_SIGNED_IN_STORAGE_KEY) === "true", tab);
  if (count > 0) document.documentElement.setAttribute(ATTRIBUTE, String(count));
  else document.documentElement.removeAttribute(ATTRIBUTE);
}

/** What a tab turned out to show. */
export function rememberSavedTiles(tab: Tab, count: number): void {
  const kept = localStore.get(SAVED_TILES_KEY);
  const other = held(kept, false, tab === "cards" ? "cookbook" : "cards");
  if (count + other === 0) localStore.remove(SAVED_TILES_KEY);
  else localStore.set(SAVED_TILES_KEY, (tab === "cards" ? [count, other] : [other, count]).join(","));
}
