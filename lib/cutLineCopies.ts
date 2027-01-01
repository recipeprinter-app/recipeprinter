/**
 * The copies of each card that carry its color past a cut line (`Slot` in
 * components/print/TwoUpPrintPages.tsx), made as a print starts and dropped
 * when it's over.
 *
 * Drawn with the page, they were five more of every card, front and back, that
 * only paper ever shows: most of a large deck's page, and the reason opening
 * and editing one froze on an iPhone (2026-12-30).
 *
 * Each is a clone of the card beside it rather than another drawing of the
 * recipe. Nothing can be measured once a print has started, and the card's
 * columns already are; the clone carries them, so a copy can't come out laid
 * out differently from the card it continues.
 *
 * A print drawn again (an option changed in the iPhone's sheet, Android's second
 * pass) sends `beforeprint` again first, so the copies are always there for it
 * (lib/printRecordings.ts).
 *
 * React draws the holders empty and never looks inside them.
 */

/** Marks an empty holder for one copy of its slot's card. */
export const CARD_COPY_ATTRIBUTE = "data-card-copy";

/**
 * Changes what every holder has inside, as one change to the page.
 *
 * The pages come out of the document while their holders fill and go straight
 * back in the same task, so nothing paints without them. Filled in place, each
 * copy was a change of its own, and on an iPhone (iOS 26.5 simulator) the 340
 * of a 34-recipe deck took 1.6s as the print started and 2s as it ended. Like
 * this it's about 0.03s.
 */
function fillHolders(contents: (holder: Element) => Node[]): void {
  const root = document.querySelector(".rp-twoup");
  const pages = root?.firstElementChild;
  const holders = pages?.querySelectorAll(`[${CARD_COPY_ATTRIBUTE}]`);
  if (!root || !pages || !holders?.length) return;
  pages.remove();
  try {
    holders.forEach((holder) => holder.replaceChildren(...contents(holder)));
  } finally {
    root.append(pages);
  }
}

/** Called from `beforeprint`, once the deck is drawn. Safe to call twice. */
export function addCutLineCopies(): void {
  fillHolders((holder) => {
    const card = holder.closest(".rp-twoup__slot")?.querySelector(":scope > .recipe-card");
    return card ? [card.cloneNode(true)] : [];
  });
}

export function removeCutLineCopies(): void {
  fillHolders(() => []);
}
