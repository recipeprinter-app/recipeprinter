import { stripRichText } from "@/lib/richText";

/**
 * Blank lines in the ingredients and steps.
 *
 * A cook puts one in to space a list out, or to push what follows into the
 * next column. It prints as a line of space: no bullet, no number.
 *
 * Stored as a line holding one space, because a line holding NOTHING already
 * means something else: a section with no lines yet (`promoteLineToSection`),
 * and the empty rows Enter used to leave in saved recipes. Those draw nothing,
 * and have to go on drawing nothing so the cards they're on print as they did.
 * Releases before this one draw both as nothing, so either is safe to read.
 */
export const BLANK_LINE = " ";

/** Whether a stored line, or what a field was left holding, is a blank line. */
export function isBlankLine(text: string | undefined): boolean {
  if (!text) return false;
  // Not a line break: a browser leaves one in a field that was emptied.
  return /^[^\S\r\n]+$/.test(stripRichText(text));
}

/** The list without blank lines at its end, where there's nothing to push. */
export function withoutTrailingBlankLines<T>(lines: T[], text: (line: T) => string): T[] {
  let end = lines.length;
  while (end > 0 && isBlankLine(text(lines[end - 1]))) end -= 1;
  return end === lines.length ? lines : lines.slice(0, end);
}
