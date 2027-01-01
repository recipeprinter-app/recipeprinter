/**
 * The recipes a contributor has lined up to send to someone's cookbook
 * (`/c/{token}`), before any are sent. Each becomes its own submission with
 * its own key, so a retry never stores one twice and the organizer decides on
 * each by itself. Pure: `app/c/useGuestRecipes.ts` is the React around it.
 */
import {
  EMPTY_SUBMISSION_FORM,
  linesOf,
  submissionFormFrom,
  submittedFieldsOf,
  type SubmissionForm,
  type SubmissionMethod,
  type SubmittedRecipe,
} from "@/lib/book/collection";
import type { Recipe } from "@/types/recipe";

/** The most recipes sent at one time (Amelia, 2026-12-28). More can follow. */
export const MAX_GUEST_RECIPES = 10;

export interface GuestRecipe {
  /** A Paprika recipe keeps its library id, so the picker can mark it added. */
  id: string;
  /** Sent with every attempt, so the server stores this recipe once. */
  submissionKey: string;
  status: "reading" | "ready";
  method: SubmissionMethod;
  /** What stands in for a title while it is being read. */
  label: string;
  form: SubmissionForm;
  /** As it was read; null when the contributor is typing it in. */
  read: SubmittedRecipe | null;
  /** What it was read from: the card's or page's own pictures. */
  photos: string[];
  /** Their picture of the dish. */
  dishPhoto: string | null;
  /** The part of it they want shown, made into it when it is sent. */
  dishCrop?: { zoom: number; focusX: number; focusY: number };
  /** The contributor's memory of this recipe. */
  note: string;
  /** Something to know about this one, like a read that didn't work. */
  notice?: string;
  /** The text being read, so a reload before it has been doesn't lose it. */
  pasted?: string;
  /** It came back after a reload without some of its photos (lib/guestDraft). */
  photosLost?: boolean;
}

export function roomFor(list: readonly GuestRecipe[]): number {
  return Math.max(0, MAX_GUEST_RECIPES - list.length);
}

export function readingRecipe(id: string, method: SubmissionMethod, label: string, pasted?: string): GuestRecipe {
  return {
    id, submissionKey: id, status: "reading", method, label, form: EMPTY_SUBMISSION_FORM, read: null, photos: [], dishPhoto: null, note: "",
    ...(pasted ? { pasted } : {}),
  };
}

export function readyRecipe(
  id: string,
  submissionKey: string,
  method: SubmissionMethod,
  recipe: Recipe,
  photos: string[],
): GuestRecipe {
  const read = submittedFieldsOf(recipe);
  return { id, submissionKey, status: "ready", method, label: "", form: submissionFormFrom(read), read, photos, dishPhoto: null, note: "" };
}

/**
 * A read that finished: its recipes take the place of the one being read, as
 * many as there is room for. `dropped` is how many had none. One removed while
 * it was being read stays removed.
 */
export function withRecipesRead(
  list: readonly GuestRecipe[],
  id: string,
  recipes: readonly Recipe[],
  photos: string[],
  newKey: () => string,
): { list: GuestRecipe[]; dropped: number } {
  const at = list.findIndex((entry) => entry.id === id);
  if (at < 0) return { list: [...list], dropped: 0 };
  const waiting = list[at]!;
  const taken = recipes.slice(0, roomFor(list) + 1);
  const ready = taken.map((recipe, index) => {
    const key = index === 0 ? waiting.submissionKey : newKey();
    const entry = readyRecipe(index === 0 ? waiting.id : key, key, waiting.method, recipe, photos);
    return index === 0 ? { ...entry, note: waiting.note } : entry;
  });
  return { list: [...list.slice(0, at), ...ready, ...list.slice(at + 1)], dropped: recipes.length - taken.length };
}

/** The first line names the recipe, rather than being the recipe itself typed
    on one line, which in the name's box looked as if it had been lost. */
function readsAsName([first = "", ...rest]: string[]): boolean {
  return first.length > 0 && first.length <= 80 && (rest.length > 0 || !/[,;.]/.test(first));
}

/**
 * A read that didn't work: the same recipe, to type in. Its photos stay with
 * it, and pasted text is put in the form rather than thrown away.
 */
export function withReadFailed(
  list: readonly GuestRecipe[],
  id: string,
  notice: string,
  kept: { photos?: string[]; text?: string } = {},
): GuestRecipe[] {
  const lines = linesOf(kept.text ?? "");
  const named = readsAsName(lines);
  const form = { ...EMPTY_SUBMISSION_FORM, title: named ? lines[0]! : "", steps: lines.slice(named ? 1 : 0).join("\n") };
  return list.map((entry) =>
    entry.id === id ? { ...entry, status: "ready" as const, form, read: null, photos: kept.photos ?? [], notice } : entry,
  );
}

/**
 * What a reload brings back (lib/guestDraft). One that was still being read
 * never will be now, so it is one to type in, with any text they had pasted.
 */
export function withReadsStopped(list: readonly GuestRecipe[], notice: string): GuestRecipe[] {
  return list.reduce<GuestRecipe[]>(
    (all, entry) => (entry.status === "reading" ? withReadFailed(all, entry.id, notice, { text: entry.pasted }) : all),
    [...list],
  );
}

/** What one submission can carry (CookPilot's LIMITS.photos and the callable's
    10 MB request, with room for the recipe). */
const MAX_SENT_PHOTOS = 4;
const MAX_SENT_PHOTO_CHARS = 8_500_000;

/**
 * The photos to send. The dish goes first, since the first becomes the
 * recipe's picture in the book. A page there isn't room for is left out: it
 * has been read already.
 */
export function photosToSend({ dishPhoto, photos }: Pick<GuestRecipe, "dishPhoto" | "photos">): string[] {
  let chars = 0;
  return [...(dishPhoto ? [dishPhoto] : []), ...photos].slice(0, MAX_SENT_PHOTOS).filter((photo) => {
    if (chars + photo.length > MAX_SENT_PHOTO_CHARS) return false;
    chars += photo.length;
    return true;
  });
}
