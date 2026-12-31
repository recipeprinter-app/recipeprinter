"use client";

/**
 * Reordering recipes inside their chapter without dragging: Option (Alt) and
 * the up or down arrow on a recipe, in the page list and in Organize, and the
 * tile menu's Move earlier and Move later. Each move is read out, and the
 * recipe keeps the focus, so it can be pressed again.
 */
import { useEffect, useRef, type MutableRefObject } from "react";
import { useProjectMetaStore, useBookSortStore } from "@/app/print/state/stores";
import { announce, readyToAnnounce } from "@/lib/announce";
import { moveByStep } from "@/lib/book/moveByStep";
import { useBookKindWords } from "@/lib/bookKind";

export interface RailStepMoveDeps {
  railScrollRef: MutableRefObject<HTMLElement | null>;
  effectiveRailSelection: ReadonlySet<string>;
  orderedRailSelection: (selection?: ReadonlySet<string>) => string[];
  itemIdsForSection: (sectionId: string) => string[];
  sectionAndIndexForItem: (itemId: string) => { sectionId: string; index: number } | null;
  /** Asks for what reordering needs; refused, nothing moves. */
  allowReorder: () => boolean;
}

/** How long a moved recipe is held on to while its pages are drawn again. */
const HOLD_FRAMES = 30;

export function useRailStepMove({ railScrollRef, effectiveRailSelection, orderedRailSelection, itemIdsForSection, sectionAndIndexForItem, allowReorder }: RailStepMoveDeps) {
  const { say } = useBookKindWords();
  const projectMeta = useProjectMetaStore();
  const { markCustomOrder } = useBookSortStore();
  const holding = useRef(0);
  /** The recipe being held on to. The list draws its rows by position, so for
      a moment the focus is on whichever recipe took the old place. */
  const held = useRef<string | null>(null);
  const letGo = () => {
    window.cancelAnimationFrame(holding.current);
    held.current = null;
  };

  const tileOf = (id: string) =>
    railScrollRef.current?.querySelector<HTMLElement>(`[data-rail-recipe="${CSS.escape(id)}"]`) ?? null;
  const nameOf = (id: string) =>
    tileOf(id)?.querySelector(".recipe-page-rail__title")?.textContent?.trim() || "Recipe";

  /** Keeps the focus on a moved recipe while its pages are measured again.
      Given up at the next key or press, or once the focus leaves the list. */
  const keepFocus = (id: string) => {
    letGo();
    held.current = id;
    let frames = 0;
    const hold = () => {
      const button = tileOf(id)?.querySelector<HTMLElement>(".recipe-page-rail__item-main");
      const focused = document.activeElement;
      if (focused && focused !== document.body && !focused.matches(".recipe-page-rail__item-main")) return letGo();
      if (button && focused !== button) button.focus({ preventScroll: true });
      if (frames === 1) button?.scrollIntoView({ block: "nearest" });
      frames += 1;
      if (frames < HOLD_FRAMES) holding.current = window.requestAnimationFrame(hold);
      else held.current = null;
    };
    holding.current = window.requestAnimationFrame(hold);
  };

  /** Whether these can move together: all in one chapter. */
  const inOneChapter = (ids: readonly string[]) =>
    new Set(ids.map((id) => sectionAndIndexForItem(id)?.sectionId)).size === 1;

  const moveBy = (ids: readonly string[], step: -1 | 1) => {
    const first = ids[0];
    const at = first === undefined ? null : sectionAndIndexForItem(first);
    if (!at || !inOneChapter(ids)) return;
    if (!allowReorder()) return;
    const shown = new Set(
      Array.from(railScrollRef.current?.querySelectorAll<HTMLElement>("[data-rail-recipe]") ?? []).map(
        (tile) => tile.dataset.railRecipe!,
      ),
    );
    const move = moveByStep(itemIdsForSection(at.sectionId), new Set(ids), step, shown);
    const what = ids.length > 1 ? `${ids.length} recipes` : nameOf(first!);
    if (!move) {
      announce(`${what} already ${step === -1 ? "first" : "last"}`);
      return;
    }
    markCustomOrder();
    projectMeta.moveItems([...ids], at.sectionId, move.index);
    const chapter = projectMeta.meta.sections.find((section) => section.id === at.sectionId)?.title?.trim();
    announce(`${what} moved to ${move.place} of ${move.of}${chapter ? ` in ${chapter}` : ""}`);
  };

  const latest = useRef({ moveBy, keepFocus, letGo, inOneChapter, effectiveRailSelection, orderedRailSelection, say });
  latest.current = { moveBy, keepFocus, letGo, inOneChapter, effectiveRailSelection, orderedRailSelection, say };

  useEffect(() => {
    readyToAnnounce();
    const letGoOfIt = () => latest.current.letGo();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Alt") return;
      const again = held.current;
      letGoOfIt();
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const button = (event.target as Element | null)?.closest?.(".recipe-page-rail__item-main");
      const id = again ?? button?.closest<HTMLElement>("[data-rail-recipe]")?.dataset.railRecipe;
      if (!button || !id || !railScrollRef.current?.contains(button)) return;
      event.preventDefault();
      const now = latest.current;
      // As a drag does: one of the selected recipes carries the rest with it.
      const ids = now.effectiveRailSelection.has(id) ? now.orderedRailSelection() : [id];
      if (!now.inOneChapter(ids)) {
        announce(now.say("The selected recipes are in different chapters. Use Move instead."));
        return;
      }
      now.moveBy(ids, event.key === "ArrowUp" ? -1 : 1);
      now.keepFocus(id);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", letGoOfIt);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", letGoOfIt);
      letGoOfIt();
    };
  }, [railScrollRef]);

  return {
    canStep: inOneChapter,
    step: (ids: readonly string[], by: -1 | 1) => {
      moveBy(ids, by);
      if (ids[0] !== undefined) keepFocus(ids[0]);
    },
  };
}
