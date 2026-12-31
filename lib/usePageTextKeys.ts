"use client";

/**
 * Editing a page's words with the keyboard. The pages could be reached with
 * Tab, but their words only opened to a mouse (experience audit, 2026-12-31).
 *
 * The page in view takes the focus; Enter opens its first words; Tab and
 * Shift+Tab go to the words after and before, saving each as it is left; Escape
 * goes back to the page. Past the last words, Tab carries on out of the page.
 */
import { useEffect } from "react";
import { FIELD, WORDS } from "@/lib/editableWords";

/** The page's words in the order they are read, an open one as its field. */
function wordsOn(page: HTMLElement): HTMLElement[] {
  const all = Array.from(page.querySelectorAll<HTMLElement>(`${FIELD}, ${WORDS}`)).filter(
    // On the card itself: the page's toolbars have fields of their own.
    (el) => el.closest(".recipe-card") && el.getClientRects().length > 0 && !el.hasAttribute("disabled"),
  );
  return all.filter((el) => !all.some((other) => other !== el && el.contains(other)));
}

function open(words: HTMLElement) {
  words.scrollIntoView({ block: "nearest" });
  if (words.matches(FIELD)) {
    words.focus({ preventScroll: true });
    return;
  }
  // A card's line opens on click, a cover's or chapter's on mousedown.
  words.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  if (words.isConnected) words.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
}

/** Goes back to the page once its field has closed, unless something else took the focus. */
function backToPage(page: HTMLElement) {
  window.requestAnimationFrame(() =>
    window.requestAnimationFrame(() => {
      if (document.activeElement === document.body && page.isConnected) page.focus({ preventScroll: true });
    }),
  );
}

export function usePageTextKeys(deck: HTMLElement | null) {
  useEffect(() => {
    if (!deck) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const page = target.closest<HTMLElement>("[data-deck-page]");
      if (!page || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
      if (target === page) {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        // A page that isn't the one being edited has to be chosen first, as a press does.
        if (wordsOn(page).length === 0) page.click();
        let tries = 0;
        const first = () => {
          const words = wordsOn(page)[0];
          if (words) open(words);
          else if (++tries < 12) window.requestAnimationFrame(first);
        };
        window.requestAnimationFrame(first);
        return;
      }
      if (!target.matches(FIELD) || !target.closest(".recipe-card")) return;
      if (event.key === "Escape" || event.key === "Enter") {
        backToPage(page);
        return;
      }
      if (event.key !== "Tab") return;
      const words = wordsOn(page);
      const at = words.indexOf(target);
      const to = at + (event.shiftKey ? -1 : 1);
      if (at === -1 || to < 0 || to >= words.length) return;
      event.preventDefault();
      const next = words[to]!;
      target.blur();
      // Leaving a field saves it, which can redraw the page: the words are
      // found again by their place unless they are still where they were.
      window.requestAnimationFrame(() => {
        const now = wordsOn(page);
        const again = next.isConnected ? next : now[Math.min(to, now.length - 1)];
        if (again) open(again);
      });
    };
    deck.addEventListener("keydown", onKeyDown);
    return () => deck.removeEventListener("keydown", onKeyDown);
  }, [deck]);
}
