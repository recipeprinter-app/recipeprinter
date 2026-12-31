/** What a PDF's page holds, as far as pdf.js can say: its text layer, and whether a picture is drawn on it. */
export type PdfPageContent = { text: string; picture: boolean };

/** CookPilot refuses `ocrText` over 40,000 characters. */
export const MAX_PDF_TEXT_CHARS = 40_000;
/** CookPilot takes ten pictures in one import. */
export const MAX_PICTURE_PAGES = 10;
/** Pages opened to look for text. The character limit ends most reads long before; this bounds a book of blank pages. */
export const MAX_PDF_PAGES = 60;
/** Fewer real characters than this across the whole PDF means it is a scan. */
const MIN_TEXT_CHARS = 80;
/** Fewer than this on one page is a page number or a footer, not the page's writing. */
const MIN_PAGE_TEXT_CHARS = 20;

export type PdfReadPlan =
  | { kind: "text"; ocrText: string; pagesRead: number; picturePagesSkipped: number }
  | { kind: "pages"; pages: number[]; pagesRead: number; picturePagesSkipped: 0 };

const letters = (text: string) => text.replace(/\s/g, "").length;

/**
 * How to read a PDF so nothing in it is dropped without us knowing. `pages` are
 * the pages looked at, in order; `pageCount` is how many there are.
 *
 * Typed pages go as their text, whole pages only, so a limit never cuts a
 * recipe mid-line. Pictures of pages go as pictures. A PDF with both (a typed
 * recipe with a scanned card behind it) goes as pictures, which read both; when
 * it's too long for that, its text goes and the pages left out are counted.
 * `pagesRead` below `pageCount`, or any page skipped, is said to the cook
 * (lib/importCutShort).
 */
export function pdfReadPlan(pages: readonly PdfPageContent[], pageCount: number): PdfReadPlan {
  const typed = pages.reduce((sum, page) => sum + letters(page.text), 0) >= MIN_TEXT_CHARS;
  const isPicture = (page: PdfPageContent) => page.picture && letters(page.text) < MIN_PAGE_TEXT_CHARS;
  if (!typed || (pages.some(isPicture) && pageCount <= MAX_PICTURE_PAGES)) {
    const count = Math.min(pageCount, MAX_PICTURE_PAGES);
    return { kind: "pages", pages: Array.from({ length: count }, (_, index) => index + 1), pagesRead: count, picturePagesSkipped: 0 };
  }
  let ocrText = "";
  let pagesRead = 0;
  let picturePagesSkipped = 0;
  for (const page of pages) {
    const next = [ocrText, page.text.trim()].filter(Boolean).join("\n\n");
    if (next.length > MAX_PDF_TEXT_CHARS) {
      // One page longer than the limit on its own: as much of it as fits.
      if (pagesRead === 0) ocrText = next.slice(0, MAX_PDF_TEXT_CHARS);
      break;
    }
    ocrText = next;
    pagesRead += 1;
    if (isPicture(page)) picturePagesSkipped += 1;
  }
  return { kind: "text", ocrText, pagesRead, picturePagesSkipped };
}
