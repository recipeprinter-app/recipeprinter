"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Section } from "@/types/recipe";

interface UseRailSelectionOptions {
  /** Book order source — ranges and ordering follow section + item order. */
  sections: Section[];
  organizeMode: boolean;
  enterOrganizeMode: () => void;
  /** The recipe on the page currently in view: where a Shift range starts
      before anything was clicked, and the first of the selection when
      selecting starts from the page rail (see `toggleRailSelection`). */
  activeSelectableRecipeId: string | null;
}

/**
 * Rail multi-select (cookbook): the organizer's Select, or Cmd/Ctrl-click,
 * starts one (`selecting`); then a tile toggles in and out of it, Shift selects a range in book order, and the
 * organizer's "Select all" takes everything it is showing.
 *
 * What is selected is exactly what the organizer shows as selected, because a
 * bulk move acts on it. The page in view used to be folded in silently, so
 * selecting two recipes moved three.
 *
 * Pure selection state — the actions it feeds (e.g. "make a section from the
 * selection") live in the print page, which consumes `orderedRailSelection` /
 * `clearRailSelection`.
 */
export function useRailSelection({
  sections,
  organizeMode,
  enterOrganizeMode,
  activeSelectableRecipeId,
}: UseRailSelectionOptions) {
  const [selectedRailIds, setSelectedRailIds] = useState<ReadonlySet<string>>(() => new Set());
  /** Ticks are on the tiles and the bar is up, from Select or the first tick
      until the bar's X, a move, or leaving the organizer. */
  const [selecting, setSelecting] = useState(false);
  const [railAnchorId, setRailAnchorId] = useState<string | null>(null);

  /** Every recipe in the book, in book order. Pages of the book's own (a blank
      page) are not recipes and are never selected. */
  const recipeIds = useMemo(
    () => sections.flatMap((section) => section.items).filter((item) => !item.pageKind).map((item) => item.id),
    [sections],
  );

  // Only recipes still in the book, so a deleted one can't linger in the count
  // or a move. Read here rather than cleared on every change to the book: a
  // photo finishing its upload changes the book too, and emptied the selection
  // under the cook's hand.
  const effectiveRailSelection = useMemo<ReadonlySet<string>>(() => {
    if (selectedRailIds.size === 0) return selectedRailIds;
    return new Set(recipeIds.filter((id) => selectedRailIds.has(id)));
  }, [selectedRailIds, recipeIds]);

  // Selecting is the organizer's; the page rail never opens with one left over.
  useEffect(() => {
    if (organizeMode) return;
    setSelectedRailIds((current) => (current.size ? new Set() : current));
    setSelecting(false);
  }, [organizeMode]);

  /** Started from the page rail, the recipe in view counts as the first one
      selected, as in Finder, and the organizer opens with both shown. */
  function startingFrom(current: ReadonlySet<string>): Set<string> {
    return new Set(!organizeMode && activeSelectableRecipeId ? [activeSelectableRecipeId] : current);
  }

  function toggleRailSelection(recipeId: string) {
    if (!organizeMode) enterOrganizeMode();
    setRailAnchorId(recipeId);
    setSelecting(true);
    setSelectedRailIds((current) => {
      const next = startingFrom(current);
      if (organizeMode && next.has(recipeId)) next.delete(recipeId);
      else next.add(recipeId);
      return next;
    });
  }

  // Shift-click: select every recipe between the anchor (last clicked, else the
  // page you're on) and this one, in book order — the customary range select.
  // `among` is what the organizer is showing: a range never picks up recipes a
  // filter or search has hidden.
  function selectRailRange(recipeId: string, among: readonly string[] = recipeIds) {
    const anchor = railAnchorId ?? activeSelectableRecipeId ?? recipeId;
    const from = among.indexOf(anchor);
    const to = among.indexOf(recipeId);
    if (from === -1 || to === -1) {
      toggleRailSelection(recipeId);
      return;
    }
    if (!organizeMode) enterOrganizeMode();
    setRailSelected(among.slice(Math.min(from, to), Math.max(from, to) + 1), true);
  }

  /** Select or deselect many at once, leaving the rest of the selection alone. */
  function setRailSelected(ids: readonly string[], selected: boolean) {
    setSelecting(true);
    setSelectedRailIds((current) => {
      const next = new Set(current);
      ids.forEach((id) => (selected ? next.add(id) : next.delete(id)));
      return next;
    });
  }

  // Stable: the page clears the selection from an effect that lists it as a
  // dependency, so a new function each render re-ran that effect after every
  // commit. Its update is a no-op, but not one React can always skip, and on
  // 2026-10-09 it kept /print rendering until React threw.
  const clearRailSelection = useCallback(() => {
    setSelectedRailIds((current) => (current.size ? new Set() : current));
    setSelecting(false);
  }, []);

  const startSelecting = useCallback(() => setSelecting(true), []);

  // Selected recipe ids in book order, so a new/receiving section keeps sequence.
  function orderedRailSelection(selection: ReadonlySet<string> = effectiveRailSelection): string[] {
    return recipeIds.filter((id) => selection.has(id));
  }

  return {
    selecting,
    startSelecting,
    effectiveRailSelection,
    setRailAnchorId,
    toggleRailSelection,
    selectRailRange,
    setRailSelected,
    clearRailSelection,
    orderedRailSelection,
  };
}
