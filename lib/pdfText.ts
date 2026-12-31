/** One run of text as pdf.js reports it: `transform[5]` is its baseline. */
export type PdfTextItem = { str: string; transform: number[]; height: number; hasEOL: boolean };

const DIGITS = /^\s*\d+\s*$/;
const SLASH = /^\s*[/⁄]\s*$/;

/**
 * A fraction set in type is three runs at three heights: a small raised
 * number, a slash, a small lowered one. Read run by run it breaks the line and
 * leaves "1" above "1 ⁄ 2 cups flour", so the three become one run on the
 * slash's baseline, apart from a whole number before it.
 */
function joinFractions(items: PdfTextItem[]): PdfTextItem[] {
  const out: PdfTextItem[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const [top, slash, bottom] = [items[i], items[i + 1], items[i + 2]];
    const isFraction =
      bottom && DIGITS.test(top.str) && SLASH.test(slash.str) && DIGITS.test(bottom.str) &&
      top.height < slash.height && bottom.height < slash.height &&
      top.transform[5] > bottom.transform[5];
    if (isFraction) {
      out.push({ ...slash, str: `${top.str.trim()}/${bottom.str.trim()}`, hasEOL: bottom.hasEOL });
      i += 2;
    } else out.push(top);
  }
  return out;
}

/**
 * A page's text in reading order, one printed line per line. Ingredients and
 * steps are told apart by line, so the line breaks matter more than spacing:
 * a new line starts wherever pdf.js marks one or the baseline moves.
 */
export function pdfLines(items: PdfTextItem[]): string {
  let text = "";
  let lastY: number | null = null;
  for (const item of joinFractions(items)) {
    const y = item.transform[5];
    // A space has no height of its own and sits on its neighbour's baseline,
    // so it never says the line moved.
    const isSpace = !item.hasEOL && item.str !== "" && !item.str.trim();
    if (!isSpace && lastY !== null && Math.abs(y - lastY) > Math.max(2, item.height * 0.5) && !text.endsWith("\n")) {
      text += "\n";
    } else if (text && !text.endsWith("\n") && !text.endsWith(" ") && item.str && !item.str.startsWith(" ")) {
      text += " ";
    }
    text += item.str;
    if (item.hasEOL) text += "\n";
    if (!isSpace) lastY = y;
  }
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
