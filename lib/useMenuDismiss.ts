"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/** Where an element is, or null when none of it can be seen: gone, hidden, or
    scrolled out of every area that clips it. */
function visibleBox(el: HTMLElement): DOMRect | null {
  const own = el.getBoundingClientRect();
  let { left, top, right, bottom } = own;
  // A fixed element is cut only by the window, and an absolute one only by
  // what it is positioned against and beyond.
  let position = getComputedStyle(el).position;
  for (let node = el.parentElement; node && node !== document.body && position !== "fixed"; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (position === "absolute" && style.position === "static") continue;
    position = style.position;
    if (style.overflowX === "visible" && style.overflowY === "visible") continue;
    const clip = node.getBoundingClientRect();
    left = Math.max(left, clip.left);
    top = Math.max(top, clip.top);
    right = Math.min(right, clip.right);
    bottom = Math.min(bottom, clip.bottom);
  }
  left = Math.max(left, 0);
  top = Math.max(top, 0);
  right = Math.min(right, window.innerWidth);
  bottom = Math.min(bottom, window.innerHeight);
  return right > left && bottom > top ? own : null;
}

/** About a third of a second without moving: whatever moved it is over. */
const SETTLED_FRAMES = 20;

/**
 * How every menu and popover closes: a press outside it, Escape, or losing the
 * button it belongs to. Never because something else on the page moved.
 *
 * It used to close on any scroll or resize anywhere, to avoid a menu left
 * beside a thing it no longer points at. But the page scrolls and resizes for
 * reasons of its own: the deck gliding to the page just picked, a phone's
 * keyboard closing (a window resize on Android). A press on a menu's button at
 * such a moment opened the menu and lost it a few frames later, so the button
 * looked dead (2026-12-30, e2e/press-lands.spec.ts).
 *
 * So with a `trigger` the menu follows it: when the button moves the menu moves
 * with it, and when the button is gone or scrolled out of sight the menu
 * closes. A menu opened at a point (a right-click, a long press) has nothing to
 * follow, and closes when the person scrolls, not when the page does.
 */
export function useMenuDismiss(
  /** The menu, or every element that counts as inside it: a portalled menu
      lives apart from its trigger, and pressing either is not "outside". */
  ref: RefObject<HTMLElement | null> | Array<RefObject<HTMLElement | null>>,
  onClose: () => void,
  {
    enabled = true,
    trigger,
    onTriggerMove,
    attached = false,
  }: {
    enabled?: boolean;
    /** The button the menu opened from. Counts as inside. */
    trigger?: RefObject<HTMLElement | null>;
    /** The button moved this far since the last call: move the menu with it. */
    onTriggerMove?: (dx: number, dy: number) => void;
    /** Drawn inside the same box as its button, so it moves with it on its own. */
    attached?: boolean;
  } = {},
) {
  // Read at the moment they're needed. Callers pass fresh arrays and arrows on
  // every render, and starting over then would forget where the button was.
  const latest = useRef({ ref, onClose, trigger, onTriggerMove });
  latest.current = { ref, onClose, trigger, onTriggerMove };

  useEffect(() => {
    if (!enabled) return;

    const inside = (target: Node) => {
      const { ref: refs, trigger: button } = latest.current;
      return [...(Array.isArray(refs) ? refs : [refs]), button].some((each) => each?.current?.contains(target));
    };
    const close = () => latest.current.onClose();

    const onPointerDown = (event: PointerEvent) => {
      if (!inside(event.target as Node)) close();
    };
    // Captured, so closing the menu does not ALSO reach whatever Escape means
    // to the page underneath — in the rail that is "clear the selection", i.e.
    // the thing the menu was opened to act on.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };

    // Watched until the button is still, not checked once: the deck fits its
    // pages to a new height a few frames after the resize, with no event of its own.
    let frame = 0;
    let stillFrames = 0;
    let at = latest.current.trigger?.current?.getBoundingClientRect() ?? null;
    const follow = () => {
      frame = 0;
      const button = latest.current.trigger?.current;
      const now = button?.isConnected ? visibleBox(button) : null;
      if (!now) {
        close();
        return;
      }
      const from = at ?? now;
      at = now;
      const [dx, dy] = [now.left - from.left, now.top - from.top];
      if (dx || dy) latest.current.onTriggerMove?.(dx, dy);
      stillFrames = dx || dy ? 0 : stillFrames + 1;
      if (stillFrames < SETTLED_FRAMES) frame = requestAnimationFrame(follow);
    };
    const moved = () => {
      stillFrames = 0;
      if (!frame) frame = requestAnimationFrame(follow);
    };

    // The page may still be settling from whatever came before the press.
    if (latest.current.trigger && !attached) moved();

    let personScrolled = false;
    const onScrollGesture = (event: Event) => {
      if (!inside(event.target as Node)) personScrolled = true;
    };
    const onScroll = (event: Event) => {
      // The menu's own scroll, when it holds more rows than fit.
      if (inside(event.target as Node)) return;
      if (latest.current.trigger) moved();
      else if (personScrolled) close();
    };

    const width = document.documentElement.clientWidth;
    const onResize = () => {
      // A new width is a new layout. A new height alone is a phone's keyboard
      // or address bar coming or going.
      if (document.documentElement.clientWidth !== width) close();
      else if (latest.current.trigger && !attached) moved();
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize);
    if (!attached) {
      document.addEventListener("scroll", onScroll, true);
      window.addEventListener("wheel", onScrollGesture, { capture: true, passive: true });
      window.addEventListener("touchmove", onScrollGesture, { capture: true, passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("wheel", onScrollGesture, true);
      window.removeEventListener("touchmove", onScrollGesture, true);
    };
  }, [enabled, attached]);
}

interface MenuAnchor {
  x: number;
  y: number;
  /** Opens upward, its bottom here (MoveToSectionMenu). */
  above?: number;
}

/**
 * The point a menu opened at, moved along with its button: hand `follow` to
 * `onTriggerMove`, and place the menu from the returned point. Placing it
 * again, rather than pushing it by the same distance, keeps it on screen.
 */
export function useMenuAnchor<T extends MenuAnchor>(openedAt: T): [T, (dx: number, dy: number) => void] {
  const [anchor, setAnchor] = useState(openedAt);
  const follow = useCallback(
    (dx: number, dy: number) => setAnchor((at) => movedAnchor(at, dx, dy)),
    [],
  );
  return [anchor, follow];
}

export function movedAnchor<T extends MenuAnchor>(at: T, dx: number, dy: number): T {
  return { ...at, x: at.x + dx, y: at.y + dy, ...(at.above === undefined ? {} : { above: at.above + dy }) };
}
