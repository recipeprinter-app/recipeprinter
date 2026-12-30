import { parseRichText, segmentsToRichText, stripRichText, type RichTextSegment } from "@/lib/richText";
import type { RecipeInstruction } from "@/types/recipe";

/**
 * A step too long for one face of a card, continued on the next.
 *
 * A face normally moves whole steps, and one step that didn't fit even at the
 * smallest type had its end cut off by the printer (quality audit
 * 2026-12-30). The page split now cuts such a step into parts, each drawn like
 * a step. The recipe is never changed: a part only remembers which step it
 * shows and from where to where, counted in the letters the cook reads (bold
 * and italic markers don't count), so the numbering, an edit and a save all
 * still see the one step.
 *
 * A face with a part on it runs its steps the width of the card, in one
 * column: beside an empty or short column a long step had half the card to
 * itself, and a short step after it flipped the face between one column and
 * two on every pass, so the split never settled.
 */
export interface StepPart extends RecipeInstruction {
  partOf: RecipeInstruction;
  from: number;
  to: number;
}

function asPart(step: RecipeInstruction): StepPart | null {
  return "partOf" in step ? (step as StepPart) : null;
}

/** The recipe's own step: itself, unless it is a part of one. */
export function wholeStep(step: RecipeInstruction): RecipeInstruction {
  return asPart(step)?.partOf ?? step;
}

/** Where in its step this starts: 0 for a whole step and for a first part. */
export function partStart(step: RecipeInstruction): number {
  return asPart(step)?.from ?? 0;
}

/** Whether the step's last words are here. */
export function endsStep(step: RecipeInstruction): boolean {
  const part = asPart(step);
  return !part || part.to >= stripRichText(part.partOf.text).length;
}

/** The step marked as too long for a face to hold in a column. All of it is
    here until the page split cuts it. */
export function longStep(step: RecipeInstruction): StepPart {
  return asPart(step) ?? { ...step, partOf: step, from: 0, to: stripRichText(step.text).length };
}

export function isLongStep(step: RecipeInstruction): boolean {
  return asPart(step) !== null;
}

export function stepIndex(steps: readonly RecipeInstruction[] | undefined, step: RecipeInstruction): number {
  return (steps ?? []).indexOf(wholeStep(step));
}

function part(whole: RecipeInstruction, from: number, to: number): StepPart {
  if (from <= 0 && to >= stripRichText(whole.text).length) return longStep(whole);
  const cut: RichTextSegment[] = [];
  let at = 0;
  for (const segment of parseRichText(whole.text)) {
    const text = segment.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (text) cut.push({ ...segment, text });
    at += segment.text.length;
  }
  return { ...whole, text: segmentsToRichText(cut), partOf: whole, from, to };
}

/** A step (or part) as two, the second starting `length` letters in. */
export function splitStep(step: RecipeInstruction, length: number): [RecipeInstruction, RecipeInstruction] | null {
  const whole = wholeStep(step);
  const from = partStart(step);
  const to = asPart(step)?.to ?? stripRichText(whole.text).length;
  const at = from + length;
  return at > from && at < to ? [part(whole, from, at), part(whole, at, to)] : null;
}

/** Parts of one step that land on the same face are one line again. All of them
    together are the long step, whole. */
export function joinParts(steps: RecipeInstruction[]): RecipeInstruction[] {
  const joined: RecipeInstruction[] = [];
  for (const step of steps) {
    const before = joined.length ? asPart(joined[joined.length - 1]) : null;
    const here = asPart(step);
    if (before && here && before.partOf === here.partOf && before.to === here.from) {
      joined[joined.length - 1] = part(here.partOf, before.from, here.to);
    } else {
      joined.push(step);
    }
  }
  return joined;
}

/**
 * Where to break `text` so that no more than `fits` letters come before: after
 * a sentence when one ends in the second half of the room, else between words
 * (never between an amount and its unit), else as far as it goes.
 */
export function stepBreak(text: string, fits: number): number {
  const room = Math.min(fits, text.length);
  let sentence = 0;
  let word = 0;
  for (const match of text.slice(0, room + 1).matchAll(/\s+/g)) {
    const end = match.index + match[0].length;
    if (end > room || match.index === 0) continue;
    const before = text.slice(Math.max(0, match.index - 3), match.index);
    if (/[.!?…。！？]["'”’)\]]*$/.test(before) || match[0].includes("\n")) sentence = end;
    if (!/[\d¼-¾⅐-⅞]$/.test(before)) word = end;
  }
  if (sentence >= room / 2) return sentence;
  if (word > 0) return word;
  // Mid-word is the last resort, and never through one emoji.
  return /[\uD800-\uDBFF]/.test(text[room - 1] ?? "") ? room - 1 : room;
}
