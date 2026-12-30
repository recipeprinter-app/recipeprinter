import { describe, expect, it } from "vitest";
import { pdfLines, type PdfTextItem } from "@/lib/pdfText";

const at = (str: string, y: number, height: number, hasEOL = false): PdfTextItem => ({ str, transform: [1, 0, 0, 1, 0, y], height, hasEOL });

// Items as pdf.js reads them off a page Chrome saved (quality audit
// 2026-12-30). "1½ cups flour" set with a raised 1 and a lowered 2 came out
// as "1" on one line and "1 ⁄ 2 cups flour" on the next.
describe("pdfLines", () => {
  it("reads a typeset fraction as one amount on its own line", () => {
    expect(
      pdfLines([
        at("Ingredients", 712.5, 15.7), at("", 685.8, 0, true),
        at("1", 685.8, 10.5), at("1", 690, 6.8), at("⁄", 685.8, 10.5), at("2", 682.9, 6.8), at(" ", 682.9, 0), at("cups flour", 685.8, 10.5),
        at("", 675, 0, true),
        at("3", 675, 6.8), at("⁄", 670.8, 10.5), at("4", 667.9, 6.8), at(" ", 667.9, 0), at("cup sugar", 670.8, 10.5, true),
        at("2. Whisk 2", 656.5, 10.5), at("1", 660.8, 8.7), at("/", 656.5, 10.5), at("3", 653.7, 8.7), at(" ", 653.7, 0), at("cups flour in.", 656.5, 10.5, true),
      ]),
    ).toBe("Ingredients\n\n1 1/2 cups flour\n\n3/4 cup sugar\n2. Whisk 2 1/3 cups flour in.");
  });

  it("starts a line where the page does, and leaves an ordinary slash alone", () => {
    expect(pdfLines([at("Serves 4", 700, 10), at("2 cups", 686, 10), at("flour", 686, 10), at("8", 672, 10), at("/", 672, 10), at("10 inch pan", 672, 10)])).toBe(
      "Serves 4\n2 cups flour\n8 / 10 inch pan",
    );
  });
});
