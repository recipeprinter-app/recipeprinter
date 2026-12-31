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
  // No total, so both print, as one long line (lib/time.ts, `recipeTime`).
  prepTime: "1 hour 30 minutes",
  cookTime: "2 hours 45 minutes",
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

/** A field on the card being edited, too narrow for what is in it. WebKit
    always counts 2px more, for the caret. */
const cutOffFields = (page: Page) =>
  page.locator("#recipe-page-deck input.recipe-card__inline-input").evaluateAll((fields) =>
    (fields as HTMLInputElement[])
      .filter((field) => field.offsetWidth > 0 && field.scrollWidth > field.clientWidth + 3)
      .map((field) => `the field "${field.value}" is cut off`),
  );

for (const size of ["card-6x4", "letter"]) {
  test(`a word longer than its line breaks instead of running off a ${size} card, in every theme`, async ({ page }) => {
    test.slow();
    const spills: Record<string, string[]> = {};
    await openPrint(page, size, longWords, "document");
    for (const { id } of RECIPE_PRINT_TEMPLATE_OPTIONS) {
      await showTheme(page, id);
      const found = [...(await overflowAsPrinted(page)), ...(await splitLabels(page)), ...(await cutOffFields(page))];
      if (found.length) spills[id] = found;
    }
    expect(spills).toEqual({});
  });
}

/**
 * One step longer than a whole card face lost its end, in every theme (quality
 * audit 2026-12-30). It carries on over as many faces as it needs: every word
 * once, in order, one number, and the steps around it where they belong.
 */
const sentences = Array.from({ length: 90 }, (_, i) => `Sentence ${i + 1} says to baste and turn it.`);
const longSteps = {
  title: "Brisket",
  ingredients: [{ raw: "1 brisket" }, { raw: "2 cups stock" }],
  instructions: [
    { step: 1, text: "Heat the oven." },
    { step: 2, text: sentences.join(" "), section: "Baste" },
    { step: 3, text: "Rest it, then slice.", section: "Baste" },
  ],
};

for (const size of ["card-6x4", "letter"]) {
  test(`a step longer than a ${size} face carries on over the next ones, in every theme`, async ({ page }) => {
    test.slow();
    const wrong: Record<string, unknown> = {};
    await openPrint(page, size, longSteps, "document");
    for (const { id } of RECIPE_PRINT_TEMPLATE_OPTIONS) {
      await showTheme(page, id);
      const steps = await page.locator("#recipe-page-deck .recipe-card__method li").evaluateAll((lines) =>
        lines
          .filter((line) => !line.closest(".recipe-card__section-groups--probe"))
          .map((line) => {
            const number = line.querySelector<HTMLElement>(".recipe-card__step-number");
            const shown = number && getComputedStyle(number).visibility !== "hidden";
            return { number: shown ? number.textContent : "", text: line.querySelector("[data-edit-text]")?.textContent ?? "" };
          }),
      );
      const read = {
        words: steps.map((step) => step.text.trim()).join(" "),
        numbers: steps.map((step) => step.number).filter(Boolean).join(),
        past: await overflowAsPrinted(page),
      };
      const right = { words: longSteps.instructions.map((step) => step.text).join(" "), numbers: "1,2,3", past: [] as string[] };
      if (JSON.stringify([read.words, read.numbers, read.past]) !== JSON.stringify([right.words, right.numbers, right.past])) {
        wrong[id] = { ...read, words: read.words === right.words ? "all there" : `${read.words.length} of ${right.words.length} letters` };
      }
    }
    expect(wrong).toEqual({});
  });
}
