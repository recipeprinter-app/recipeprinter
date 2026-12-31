/**
 * Where imported recipes land in the book, and what a Swap does with them
 * (roadmap Initiative 1, A-2 "Workflows": the first, add and swap, because
 * its bugs kept coming back: recipes landing on the first page, a failed
 * swap leaving the old recipe beside the failure). Moved out of the print
 * page's effects unchanged.
 *
 * Pure: no React, Firebase or browser APIs (scripts/print-architecture-check.mjs).
 */
import type { AddRecipeTarget } from "@/lib/addRecipeTarget";

/**
 * Where the next recipe the Add dialog brings in goes: a chapter and a
 * position in it, and what its loading placeholder follows (a recipe id, a
 * chapter id, or null for "goes last"). One value: the three always change
 * together.
 */
export interface AddTarget {
  sectionId: string | null;
  index: number | null;
  afterRecipeId: string | null;
}

export const NO_ADD_TARGET: AddTarget = { sectionId: null, index: null, afterRecipeId: null };

/** An `addRecipeTarget` / `replacementTarget` result as the add target; none is index 0. */
export function addTargetFrom(target: AddRecipeTarget | null, fallbackSectionId: string | null = null): AddTarget {
  return { sectionId: target?.sectionId ?? fallbackSectionId, index: target?.index ?? 0, afterRecipeId: target?.anchorId ?? null };
}

/**
 * The end of a chapter: the loading placeholder follows the chapter's last
 * recipe, or sits after the opener of an empty chapter (an untitled group has
 * no opener, so it goes last).
 */
export function chapterEndTarget(section: { id: string; title?: string; items: ReadonlyArray<{ id: string }> }): AddTarget {
  return {
    sectionId: section.id,
    index: section.items.length,
    afterRecipeId: section.items[section.items.length - 1]?.id ?? (section.title?.trim() ? section.id : null),
  };
}

/**
 * The recipe Swap recipe is replacing. `baseline` is null until the cook adds
 * something in the dialog, then holds the queue ids from before that add, so
 * the first recipe outside it is the replacement.
 */
export interface Swap {
  oldId: string;
  baseline: ReadonlySet<string> | null;
}

export interface Landing {
  /** Into the print job, in order. */
  add: string[];
  /** Placed in the target chapter, one after another from its index. */
  moves: Array<{ id: string; sectionId: string; index: number }>;
  /** The swap's replacement, which takes the old recipe's place, or null. */
  swappedIn: string | null;
  /** While the replacement's page is drawn, its loading card follows this. */
  afterRecipeIdWhileSwapping: string | null;
  /** The recipe to bring into view, unless one is already waiting. */
  focus: string;
}

/**
 * What one import was asked for: where it goes, and the imports still loading
 * when it was asked for, which come before it. Kept per import because the add
 * target is only ever the latest one: with several loading at once, the others
 * landed wherever the last Add was aimed, in the order they happened to finish.
 */
export interface LandingAim {
  target: AddTarget;
  behind: ReadonlySet<string>;
}

/**
 * Records the aim of every import not seen before. `waiting` is what this page
 * is importing and hasn't landed, in the order it was asked for.
 */
export function noteAims(aims: Map<string, LandingAim>, waiting: readonly string[], target: AddTarget): void {
  waiting.forEach((id, index) => {
    if (!aims.has(id)) aims.set(id, { target, behind: new Set(waiting.slice(0, index)) });
  });
}

/** Where in a chapter an import goes: after the recipe it was aimed at, and after whatever was asked for before it. */
function landingIndex(items: readonly string[], { target, behind }: LandingAim, swap: Swap | null): number {
  // The old recipe is about to go, so its replacement takes its place, not the one after.
  const anchor = target.afterRecipeId === swap?.oldId ? -1 : items.indexOf(target.afterRecipeId ?? "");
  let at = anchor >= 0 ? anchor + 1 : Math.min(target.index ?? items.length, items.length);
  while (at < items.length && behind.has(items[at]!)) at += 1;
  return at;
}

/**
 * Recipes that just finished importing for this book (`newlyReady`, in queue
 * order): where they go, and whether they complete a swap.
 *
 * `navRecipeIds` is the deck's page order, for where the old recipe stood.
 */
export function planLanding({
  newlyReady,
  target,
  aims,
  sectionIds,
  sectionItems,
  swap,
  navRecipeIds,
}: {
  newlyReady: readonly string[];
  /** The latest add target, for a recipe with no aim of its own. */
  target: AddTarget;
  aims?: ReadonlyMap<string, LandingAim>;
  sectionIds: readonly string[];
  sectionItems: (sectionId: string) => readonly string[];
  swap: Swap | null;
  navRecipeIds: ReadonlyArray<string | undefined>;
}): Landing | null {
  if (newlyReady.length === 0) return null;
  const moves: Landing["moves"] = [];
  // Each lands in the chapters as the ones before it left them.
  const chapters = new Map<string, string[]>();
  newlyReady.forEach((id, offset) => {
    const aim = aims?.get(id) ?? { target, behind: new Set(newlyReady.slice(0, offset)) };
    const sectionId = aim.target.sectionId;
    if (!sectionId || !sectionIds.includes(sectionId)) return;
    const items = chapters.get(sectionId) ?? sectionItems(sectionId).filter((item) => !newlyReady.includes(item));
    const index = landingIndex(items, aim, swap);
    items.splice(index, 0, id);
    chapters.set(sectionId, items);
    moves.push({ id, sectionId, index });
  });
  const swappedIn = swap?.baseline ? (newlyReady.find((id) => !swap.baseline!.has(id)) ?? null) : null;
  let afterRecipeIdWhileSwapping: string | null = null;
  if (swap && swappedIn) {
    const oldIndex = navRecipeIds.findIndex((id) => id === swap.oldId);
    afterRecipeIdWhileSwapping = oldIndex > 0 ? (navRecipeIds[oldIndex - 1] ?? null) : null;
  }
  return { add: [...newlyReady], moves, swappedIn, afterRecipeIdWhileSwapping, focus: swappedIn ?? newlyReady[0]! };
}

/**
 * An armed swap, after the queue changed: still waiting, over with nothing to
 * do (the old recipe went, or the dialog added nothing new, a link already in
 * the deck), or failed (every new import failed), in which case the failure
 * takes the old recipe's place, the way a successful one would.
 */
export function swapOutcome(
  swap: Swap | null,
  queue: ReadonlyArray<{ id: string; status: string }>,
): "none" | "waiting" | "over" | "failed" {
  if (!swap?.baseline) return "none";
  const fresh = queue.filter((item) => !swap.baseline!.has(item.id));
  const oldGone = !queue.some((item) => item.id === swap.oldId);
  if (oldGone || fresh.length === 0) return "over";
  if (fresh.every((item) => item.status === "error")) return "failed";
  return "waiting";
}
