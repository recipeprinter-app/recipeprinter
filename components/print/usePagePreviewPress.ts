import { useEffect, useRef } from "react";

/** What of the page shows over a phone's settings sheet while it customizes. */
const OVER_THE_SHEET = ".recipe-page-deck";

/** Whether the screen is tall enough for the page and the sheet both: the same
    height print.css asks for. */
export const sheetPreviewFits = () => window.matchMedia?.("(min-height: 481px)").matches ?? false;

/** Floating over the sheet: a press outside one closes it, not the sheet. */
const OPEN_OVER_SHEET = ".anchored-menu, .recipe-sizes-popover";

/**
 * While a phone's sheet leaves the page in view (print.css, "The page over the
 * settings"), the page can be scrolled to see what a setting changed, and a
 * press on it closes the sheet, as a press on the scrim does elsewhere.
 * Listened for on the elements themselves: iOS sends no click to the document
 * from something that isn't a control.
 */
export function usePagePreviewPress(previewing: boolean, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!previewing) return;
    const targets = Array.from(document.querySelectorAll<HTMLElement>(OVER_THE_SHEET));
    // Read as the press starts: the menu has closed itself by the click.
    let forMenu = false;
    const onDown = () => {
      forMenu = document.querySelector(OPEN_OVER_SHEET) !== null;
    };
    const onClick = () => {
      if (!forMenu) close.current();
    };
    window.addEventListener("pointerdown", onDown, true);
    for (const target of targets) target.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      for (const target of targets) target.removeEventListener("click", onClick);
    };
  }, [previewing]);
}
