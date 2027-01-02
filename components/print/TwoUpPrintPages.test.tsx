// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { usePrintOutput } from "@/app/print/state/output";
import { TwoUpPrintPages } from "@/components/print/TwoUpPrintPages";
import type { PageSheet } from "@/lib/usePrintSheets";

/* The bleed past a cut line is five more copies of every card. They used to be
 * drawn with the page, where nobody sees them: with 34 recipes they were most
 * of it, and it froze opening and editing on an iPhone (2026-12-30). */

afterEach(cleanup);

const face = (from: number) => ({
  ingredients: [{ raw: `${from} cups flour` }, { raw: `${from + 1} eggs` }],
  instructions: [{ step: 1, text: `Stir for ${from} minutes.` }],
  layout: "stacked",
});
const sheets = ["a", "b", "c"].map((id, index) => ({
  id,
  backGroupNeeded: true,
  slots: [
    { kind: "recipe", recipeId: id, recipe: { title: `Recipe ${id}`, ...face(1) }, front: face(1), back: face(5), hasBack: true, queueIndex: index },
  ],
})) as unknown as PageSheet[];

function Deck({ showCutLines }: { showCutLines: boolean }) {
  usePrintOutput({ onPrintClosed: () => {} });
  return <TwoUpPrintPages sheets={sheets} template="classic" showDescription showCutLines={showCutLines} doubleSided />;
}

const fire = (type: string) => act(() => void window.dispatchEvent(new Event(type)));
const slots = () => Array.from(document.querySelectorAll(".rp-twoup__slot--filled"));

it("copies a card past its cut lines only while it prints, each copy the card as it stands", () => {
  const { rerender } = render(<Deck showCutLines />);
  // Three recipes, front and back.
  expect(slots()).toHaveLength(6);
  const cardsIn = (slot: Element) => slot.querySelectorAll(".recipe-card");

  // Twice: a second print in the same visit gets its copies too.
  for (const title of ["first", "second"]) {
    for (const slot of slots()) expect(cardsIn(slot), `before the ${title} print`).toHaveLength(1);
    // A card's columns are measured where it's drawn, and a copy made at print
    // time never could be: it has to carry them.
    for (const slot of slots()) slot.querySelector(":scope > .recipe-card")!.setAttribute("data-measured", title);
    fire("beforeprint");
    // Samsung Internet sends it twice for one print.
    fire("beforeprint");
    for (const slot of slots()) {
      const card = slot.querySelector(":scope > .recipe-card")!;
      const copies = Array.from(slot.querySelectorAll(".rp-twoup__bleed .recipe-card"));
      expect(copies, title).toHaveLength(5);
      for (const copy of copies) expect(copy.outerHTML).toBe(card.outerHTML);
    }
    fire("afterprint");
  }
  for (const slot of slots()) expect(cardsIn(slot)).toHaveLength(1);

  // No cut lines, no bleed: the color's own edge is what gets cut along.
  rerender(<Deck showCutLines={false} />);
  fire("beforeprint");
  for (const slot of slots()) expect(cardsIn(slot)).toHaveLength(1);
});
