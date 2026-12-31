/**
 * A press on the page facing the one being edited, in an open book.
 *
 * The first press used to only select that page, and the line under it opened
 * on the second (experience audit, 2026-12-31). A press on words that can be
 * edited now selects the page and opens them, with the caret where it landed:
 * the same places that open on the page already selected. A press on anything
 * else (a photo, an empty margin) still only selects.
 */
import { flushSync } from "react-dom";
import { FIELD, WORDS } from "@/lib/editableWords";

const CONTROL = "button, a, [role='button']";

/**
 * Selects the page (`select`) and hands the same press to the page now that it
 * can be edited. All inside the one press, so a phone or tablet still opens
 * its keyboard, and nothing can move in between.
 */
export function pressFacingPage(
  press: { target: EventTarget; currentTarget: EventTarget; clientX: number; clientY: number; detail: number },
  select: () => void,
): void {
  const page = press.currentTarget as HTMLElement;
  const { clientX, clientY } = press;
  // Words being dragged over are being selected, not opened.
  const selection = window.getSelection();
  const dragged = Boolean(selection && !selection.isCollapsed);
  // `detail` 0 is a press made by the keyboard or a script: it has no place.
  if (press.detail === 0 || dragged || (press.target as Element).closest(CONTROL)) {
    select();
    return;
  }
  flushSync(select);
  const under = document.elementFromPoint(clientX, clientY);
  // The page's toolbar arrives with it, and may be over the words.
  if (!under || !page.contains(under) || under.closest(CONTROL)) return;
  const field = under.closest<HTMLElement>(FIELD);
  if (field) {
    field.focus({ preventScroll: true });
    return;
  }
  if (!under.closest(WORDS)) return;
  // A card's line opens on click, a cover's or chapter's on mousedown.
  const replay = { bubbles: true, cancelable: true, clientX, clientY, button: 0 };
  under.dispatchEvent(new MouseEvent("mousedown", replay));
  if (under.isConnected) under.dispatchEvent(new MouseEvent("click", replay));
}
