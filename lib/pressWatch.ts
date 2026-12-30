import { track } from "@/lib/analytics";

/**
 * Presses that got no answer, counted (docs/design-system.md, "A press always
 * lands"). PostHog's own dead-click capture stays off: it sends the text of
 * what was pressed, and it can't tell these apart.
 *
 * - `slipped`: the finger or button went down and came up in place, but the
 *   browser sent the control no click, because something moved or was drawn
 *   over it in between. Its handler never ran.
 * - `no_response`: the click arrived and nothing on the page changed.
 * - `before_ready`: pressed before React had the page, and replayed by
 *   lib/earlyPress.ts.
 *
 * It only watches. Controls are named by their class, never by their label,
 * which can hold a recipe's title.
 */
const CONTROL = "button, [role=button], [role=tab], [role^=menuitem], [role=switch]";
const NO_RESPONSE_MS = 2_000;
const CLICK_WAIT_MS = 400;
const STILL_PX = 8;
const HELD_MS = 500;
const MAX_PER_PAGE = 5;

/** Already chosen, so pressing it again rightly does nothing. */
const CHOSEN = "[aria-selected=true], [aria-checked=true], [aria-pressed=true], [aria-current]:not([aria-current=false])";

export function controlName(el: Element): string {
  const name = el.classList.item(0) ?? el.getAttribute("role") ?? el.tagName.toLowerCase();
  // The first class is often a utility ("btn", "flex"); the second says which.
  return [name, el.classList.item(1)].filter(Boolean).join(".").slice(0, 80);
}

export function watchPresses(): () => void {
  let sent = 0;
  const report = (kind: "slipped" | "no_response" | "before_ready", control: string, waitedMs?: number) => {
    if (sent >= MAX_PER_PAGE) return;
    sent += 1;
    track("press_unanswered", { kind, control, path: window.location.pathname, waitedMs });
  };

  const controlAt = (event: Event): HTMLElement | null => {
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>(CONTROL) : null;
    return el && !el.matches(":disabled, [aria-disabled=true]") ? el : null;
  };

  let down: { el: HTMLElement; x: number; y: number; at: number } | null = null;
  let slipTimer = 0;
  let stopWaiting = () => {};

  const onDown = (event: PointerEvent) => {
    const el = event.button === 0 ? controlAt(event) : null;
    down = el && { el, x: event.clientX, y: event.clientY, at: performance.now() };
  };
  const onUp = (event: PointerEvent) => {
    const from = down;
    down = null;
    if (!from || performance.now() - from.at > HELD_MS) return;
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > STILL_PX) return;
    const name = controlName(from.el);
    window.clearTimeout(slipTimer);
    slipTimer = window.setTimeout(() => report("slipped", name), CLICK_WAIT_MS);
  };
  const onCancel = () => {
    down = null;
  };
  const onClick = (event: MouseEvent) => {
    const el = controlAt(event);
    if (!el) return;
    window.clearTimeout(slipTimer);
    stopWaiting();
    if (!event.isTrusted || el.matches(CHOSEN)) return;
    const name = controlName(el);
    const answered = () => stopWaiting();
    // Anything at all counts: a class, a dialog, focus moving, a scroll, a
    // file window or print sheet taking the page's focus.
    const observer = new MutationObserver(answered);
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    const signs = ["scroll", "blur", "focusin", "pagehide", "visibilitychange"] as const;
    const timer = window.setTimeout(() => {
      stopWaiting();
      report("no_response", name);
    }, NO_RESPONSE_MS);
    // After this event, so the press's own focus doesn't count as its answer.
    const arm = window.setTimeout(() => signs.forEach((sign) => window.addEventListener(sign, answered, true)), 0);
    stopWaiting = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      window.clearTimeout(arm);
      signs.forEach((sign) => window.removeEventListener(sign, answered, true));
      stopWaiting = () => {};
    };
  };
  const onEarly = (event: Event) =>
    report("before_ready", "early", (event as CustomEvent<{ waitedMs?: number }>).detail?.waitedMs);

  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onCancel, true);
  window.addEventListener("click", onClick, true);
  window.addEventListener("rp:early-press", onEarly);
  return () => {
    window.clearTimeout(slipTimer);
    stopWaiting();
    window.removeEventListener("pointerdown", onDown, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onCancel, true);
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("rp:early-press", onEarly);
  };
}
