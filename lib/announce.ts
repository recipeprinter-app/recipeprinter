/**
 * Says something to a screen reader that the screen shows without words: a
 * recipe that moved, a list that changed. Nothing is drawn. For anything a
 * sighted cook would also need telling, use a toast (lib/useToast.ts).
 */
let region: HTMLElement | null = null;

/** Puts the region on the page ahead of its first message, which some screen readers need. */
export function readyToAnnounce(): HTMLElement {
  if (region?.isConnected) return region;
  region = document.createElement("div");
  region.setAttribute("aria-live", "assertive");
  region.setAttribute("aria-atomic", "true");
  region.dataset.announcer = "";
  // Off the page rather than display:none, which is never read out.
  region.style.cssText =
    "position:fixed;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;pointer-events:none";
  region.className = "no-print";
  document.body.append(region);
  return region;
}

export function announce(message: string): void {
  const live = readyToAnnounce();
  // The same words twice ("already first") are only read again if they change.
  live.textContent = live.textContent === message ? `${message}\u00a0` : message;
}
