/**
 * An import that worked but reached one of OUR limits, so something in the
 * source was never read: a PDF longer than one import takes, scanned pages left
 * out of a long typed PDF, or text longer than one answer holds. The recipe
 * keeps what was read and the cook is told what wasn't, with what to do about
 * it. (A source that is itself missing a part is different: we don't guess at
 * that. docs/product-principles.md, "Never lose what a recipe says".)
 */
export interface ImportCutShort {
  /** The PDF's pages, and how many of them from the start were read. */
  pageCount?: number;
  pagesRead?: number;
  /** Pages among those that are pictures, passed over in a long typed PDF. */
  picturePagesSkipped?: number;
  /** Photos, of several, this browser couldn't open. */
  photosUnread?: number;
  /** CookPilot had to stop before the end of what it was sent. */
  readingCutShort?: boolean;
}

export function importCutShort(found: ImportCutShort): ImportCutShort | null {
  const { pageCount = 0, pagesRead = pageCount, picturePagesSkipped = 0, photosUnread = 0, readingCutShort = false } = found;
  if (pagesRead >= pageCount && picturePagesSkipped === 0 && photosUnread === 0 && !readingCutShort) return null;
  return { pageCount, pagesRead, picturePagesSkipped, photosUnread, readingCutShort };
}

export function importCutShortMessage(cut: ImportCutShort): string {
  const { pageCount = 0, pagesRead = pageCount, picturePagesSkipped = 0, photosUnread = 0 } = cut;
  if (photosUnread > 0) {
    return photosUnread === 1
      ? "We couldn't open one of your photos, so its part of the recipe may be missing. Add that photo again as a JPG or a screenshot."
      : `We couldn't open ${photosUnread} of your photos, so their part of the recipe may be missing. Add those photos again as JPGs or screenshots.`;
  }
  if (pagesRead < pageCount) {
    return pagesRead > 0
      ? `This PDF is too long for one import, so we read pages 1 to ${pagesRead}. For the rest, save pages ${pagesRead + 1} to ${pageCount} as their own PDF and add that.`
      : "This PDF is too long for one import, so we read the start of it. For the rest, save it in smaller parts and add each one.";
  }
  if (picturePagesSkipped > 0) {
    return `${picturePagesSkipped === 1 ? "One page of this PDF is a picture" : `${picturePagesSkipped} pages of this PDF are pictures`}, so we read only the typed ones. If a recipe is on ${picturePagesSkipped === 1 ? "it" : "them"}, add ${picturePagesSkipped === 1 ? "a photo of it" : "photos of those pages"}.`;
  }
  return "This was too long to read in one import, so the end may be missing. Check it against the original, then add the rest on its own.";
}
