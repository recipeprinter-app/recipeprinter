import { track } from "@/lib/analytics";
import { FIELD, WORDS } from "@/lib/editableWords";

/**
 * Presses that got no answer, counted (docs/design-system.md, "A press always
 * lands"). PostHog's own dead-click capture stays off: it sends the text of
 * what was pressed, and it can't tell these apart.
 *
 * - `slipped`: the finger or button went down and came up in place, but the
 *   browser sent the control no click, because something moved or was drawn
 *   over it in between. Its handler never ran.
 * - `no_response`: the click arrived and nothing on the page changed.
 * - `before_ready`: pressed before React had the page, and made late by
 *   lib/earlyPress.ts. It was answered, so it is a wait and not a failure:
 *   reports keep it apart from the other two.
 *
 * Not counted, because nothing went wrong (lib/pressWatch.test.ts): a control
 * that's off or already chosen, one that acts on the way down, a drag or a
 * pinch, a finger stopping a page it set scrolling, and a press the browser
 * answered with a window of its own (choosing a file, printing). iPhone Safari
 * tells the page nothing at all about a tap that stops a scroll, so those are
 * never seen here either (docs/design-system.md).
 *
 * Words on a page that open when pressed count as a control: the page itself
 * was one until 2026-12-31. A field already open doesn't, because a press in
 * it only moves the caret, and the browser does that without telling the page.
 *
 * One report per control and kind on a page, so one person tapping a dead
 * button ten times is one event. It only watches. Controls are named by their class, never by their label,
 * which can hold a recipe's title.
 */
const CONTROL = "button, [role=button], [role=tab], [role^=menuitem], [role=switch]";
const NO_RESPONSE_MS = 2_000;
const CLICK_WAIT_MS = 400;
const STILL_PX = 8;
const HELD_MS = 500;
const MAX_PER_PAGE = 5;
/** A page scrolled this recently was still moving when the finger came down. */
const SCROLLING_MS = 150;

/** Already chosen, so pressing it again rightly does nothing. */
const CHOSEN = "[aria-selected=true], [aria-checked=true], [aria-pressed=true], [aria-current]:not([aria-current=false])";

export function controlName(el: Element): string {
  // The app's own class says which control it is; "btn btn-primary" is dozens.
  const own = Array.from(el.classList).find((name) => /^(rp|recipe|cookbook)-/.test(name));
  if (own) return own.slice(0, 80);
  const name = el.classList.item(0) ?? el.getAttribute("role") ?? el.tagName.toLowerCase();
  return [name, el.classList.item(1)].filter(Boolean).join(".").slice(0, 80);
}

export function watchPresses(): () => void {
  const sent = new Set<string>();
  const report = (kind: "slipped" | "no_response" | "before_ready", control: string, waitedMs?: number) => {
    const which = `${window.location.pathname} ${kind} ${control}`;
    if (sent.size >= MAX_PER_PAGE || sent.has(which)) return;
    sent.add(which);
    track("press_unanswered", { kind, control, path: window.location.pathname, waitedMs });
  };

  const controlAt = (event: Event): HTMLElement | null => {
    if (!(event.target instanceof Element)) return null;
    const el =
      event.target.closest<HTMLElement>(event.target.closest(FIELD) ? CONTROL : `${CONTROL}, ${WORDS}`);
    return el && !el.matches(":disabled, [aria-disabled=true]") ? el : null;
  };

  let down: { el: HTMLElement; x: number; y: number; at: number } | null = null;
  let slipTimer = 0;
  let scrolledAt = -Infinity;
  let stopWaiting = () => {};

  /** A finger on a page that is coasting stops it, and presses nothing. The
      app moving the page itself is another matter: that shouldn't cost a press. */
  const stopsScroll = (event: PointerEvent) =>
    event.pointerType === "touch" &&
    performance.now() - scrolledAt < SCROLLING_MS &&
    !document.querySelector("[data-deck-moving]");

  const onDown = (event: PointerEvent) => {
    const el = event.button === 0 && event.isPrimary !== false && !stopsScroll(event) ? controlAt(event) : null;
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
  const onScroll = () => {
    scrolledAt = performance.now();
  };
  // After the control's own handler: one that acts here has already answered.
  // On a touch screen this comes after the finger has left, so the wait for a
  // click has already begun.
  const onMouseDown = (event: MouseEvent) => {
    if (!event.defaultPrevented) return;
    down = null;
    window.clearTimeout(slipTimer);
  };
  const onClick = (event: MouseEvent) => {
    // The app opening the browser's file window, for the press before it.
    if (event.target instanceof HTMLInputElement && event.target.type === "file") stopWaiting();
    const el = controlAt(event);
    if (!el) return;
    window.clearTimeout(slipTimer);
    stopWaiting();
    if (event.defaultPrevented || !event.isTrusted || el.matches(CHOSEN)) return;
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
    window.addEventListener("beforeprint", answered, true);
    const arm = window.setTimeout(() => signs.forEach((sign) => window.addEventListener(sign, answered, true)), 0);
    stopWaiting = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      window.clearTimeout(arm);
      ["beforeprint", ...signs].forEach((sign) => window.removeEventListener(sign, answered, true));
      stopWaiting = () => {};
    };
  };
  const onEarly = (event: Event) =>
    report("before_ready", "early", (event as CustomEvent<{ waitedMs?: number }>).detail?.waitedMs);

  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onCancel, true);
  window.addEventListener("scroll", onScroll, { capture: true, passive: true });
  window.addEventListener("mousedown", onMouseDown);
  window.addEventListener("click", onClick, true);
  window.addEventListener("rp:early-press", onEarly);
  return () => {
    window.clearTimeout(slipTimer);
    stopWaiting();
    window.removeEventListener("pointerdown", onDown, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onCancel, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("mousedown", onMouseDown);
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("rp:early-press", onEarly);
  };
}
