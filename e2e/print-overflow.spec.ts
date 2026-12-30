import type { Page } from "@playwright/test";
import { expect, test } from "./guarded";
import { RECIPE_PRINT_TEMPLATE_OPTIONS } from "../lib/printTemplates";
import { deckFontScale, openPrint, overflowAsPrinted, showTheme } from "./printOverflow";

/**
 * A recipe long enough to need a back, and a second card, at the sizes people
 * print it at. The back of a card is `display: none` on screen until the cook
 * flips to it, and it still prints. It used to come out of print laid out in
 * one column while the pagination had planned two, so the footer sat on
 * step 2 and the later steps fell off the card. Identical in every browser.
 *
 * And at both ends of the text size (lib/fontScale.ts): Biggest is the same
 * recipe on a card with less room, Smallest the same with more.
 */

for (const size of ["card-6x4", "letter"]) {
  test(`a long recipe prints inside every card at ${size}, backs included`, async ({ page }) => {
    await openPrint(page, size);
    await expect(page.locator("#recipe-page-deck").getByText(/Step 30: stir the pot/).first()).toBeAttached();
    expect(await overflowAsPrinted(page)).toEqual([]);
  });
}

for (const fontScale of [0.85, 1.2]) {
  for (const size of ["card-6x4", "letter"]) {
    test(`a long recipe prints inside every card at ${size}, text size ${fontScale}, backs included`, async ({ page }) => {
      await openPrint(page, size, undefined, undefined, fontScale);
      expect(await deckFontScale(page)).toBe(fontScale);
      await expect(page.locator("#recipe-page-deck").getByText(/Step 30: stir the pot/).first()).toBeAttached();
      expect(await overflowAsPrinted(page)).toEqual([]);
    });
  }
}

/**
 * A web address in a step and a title that is one long word ran off the side of
 * the card in every theme, and the printer cut them there (quality audit
 * 2026-12-30). Every theme, since each sets its own type and margins. Making
 * room for one must not cost the short words beside it: a long credit line
 * squeezed its label into "SOURC / E".
 */
const unbroken = "abcdefghijklmnopqrstuvwxyz0123456789".repeat(3);
const longWords = {
  title: "Donaudampfschifffahrtsgesellschaftskapitänskuchen",
  contributedBy: "Great-Great-Grandmother Wilhelmina Featherstonehaugh-Cholmondeley of Saskatchewan",
  ingredients: [{ raw: `1 cup from https://example.com/${unbroken}` }],
  instructions: [{ step: 1, text: `See https://example.com/${unbroken} for the photo.` }],
  note: `https://example.com/${unbroken}`,
};

/** A fact's label ("Source") drawn on more than one line. */
const splitLabels = (page: Page) =>
  page.locator("#recipe-page-deck .recipe-card__fact-label").evaluateAll((labels) =>
    labels.flatMap((label) => {
      const range = document.createRange();
      range.selectNodeContents(label);
      const lines = new Set(Array.from(range.getClientRects(), (box) => Math.round(box.top / 4)));
      return lines.size > 1 ? [`the label "${label.textContent}" is split`] : [];
    }),
  );

for (const size of ["card-6x4", "letter"]) {
  test(`a word longer than its line breaks instead of running off a ${size} card, in every theme`, async ({ page }) => {
    test.slow();
    const spills: Record<string, string[]> = {};
    await openPrint(page, size, longWords, "document");
    for (const { id } of RECIPE_PRINT_TEMPLATE_OPTIONS) {
      await showTheme(page, id);
      const found = [...(await overflowAsPrinted(page)), ...(await splitLabels(page))];
      if (found.length) spills[id] = found;
    }
    expect(spills).toEqual({});
  });
}
