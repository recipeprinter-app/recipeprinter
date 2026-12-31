"use client";

/**
 * The page list keeps the page on screen in sight. Moving through a book in the
 * preview, coming back from Organize or landing on a new recipe left the list
 * where it was, so finding your place in a long book meant scrolling through
 * all of it (experience audit, 2026-12-31).
 *
 * It moves only when the page changes and only when that page's row is out of
 * sight, by as little as it takes, and never under the cook's pointer, so it
 * doesn't fight someone scrolling or dragging in the list. Its own `scrollTop`, not `scrollIntoView`, which would move the
 * preview's scroller too (only `useDeckScroller` does that).
 */
import { useEffect, useRef, type MutableRefObject } from "react";

/** Room left between the row and the list's edge. */
const MARGIN = 12;

/** Where the list should scroll to so `row` shows between `top` and `bottom`, or null if it does. */
export function scrollTopToShow(
  scrollTop: number,
  view: { top: number; bottom: number },
  row: { top: number; bottom: number },
): number | null {
  const above = row.top - MARGIN - view.top;
  const below = row.bottom + MARGIN - view.bottom;
  if (above >= -MARGIN && below <= MARGIN) return null;
  // A row taller than the list shows its top.
  const by = above < 0 || row.bottom - row.top > view.bottom - view.top ? above : below;
  return Math.max(0, scrollTop + by);
}

export function useRailFollowsPage({ railScrollRef, activeNavIndex, focusedSheet, organizing }: {
  railScrollRef: MutableRefObject<HTMLElement | null>;
  activeNavIndex: number;
  focusedSheet: number | null | undefined;
  /** The organizer marks no page. Leaving it brings the page back in sight. */
  organizing: boolean;
}) {
  const wasOrganizing = useRef(false);
  useEffect(() => {
    if (organizing) {
      wasOrganizing.current = true;
      return;
    }
    let frame = 0;
    let attempts = 0;
    // A new page's row can be drawn a few frames after it becomes the page on
    // screen, and the organizer slides shut first.
    const follow = () => {
      const rail = railScrollRef.current;
      const row = rail?.querySelector<HTMLElement>(".recipe-page-rail__item.is-active");
      if (!rail || !row || rail.closest(".recipe-print-shell--organize-animating")) {
        attempts += 1;
        if (attempts < 60) frame = window.requestAnimationFrame(follow);
        return;
      }
      const leftOrganizer = wasOrganizing.current;
      wasOrganizing.current = false;
      if (!leftOrganizer && rail.matches(":hover")) return;
      const box = rail.getBoundingClientRect();
      const header = rail.querySelector<HTMLElement>(".recipe-page-rail__head");
      const top = header ? Math.max(box.top, header.getBoundingClientRect().bottom) : box.top;
      const next = scrollTopToShow(rail.scrollTop, { top, bottom: box.bottom }, row.getBoundingClientRect());
      if (next !== null) rail.scrollTop = next;
    };
    frame = window.requestAnimationFrame(follow);
    return () => window.cancelAnimationFrame(frame);
  }, [railScrollRef, activeNavIndex, focusedSheet, organizing]);
}
