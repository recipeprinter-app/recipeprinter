"use client";

import { ICON_SIZE, PlusIcon } from "@/components/icons";
import { CollectReadyBadge } from "@/components/import/CollectRecipes";
import { useCollectRecipesEntry } from "@/components/import/CollectRecipesContext";
import { BUY_AND_ADD_RECIPES } from "@/lib/bookCapAdd";

/** What a cookbook's Add recipes says, on the button and in its menu alike. */
export function addToBookLabel(capReached: boolean, unlockIsGift: boolean): string {
  if (!capReached) return "Add recipes";
  return unlockIsGift ? "Unlock & add recipes" : BUY_AND_ADD_RECIPES;
}

/**
 * "Add recipes", first under the rail button's arrow (Amelia, 2026-12-31): the
 * same press as the button, with how many collected recipes wait inside.
 */
export function AddRecipesMenuItem({ label, onSelect }: { label: string; onSelect: () => void }) {
  const waiting = useCollectRecipesEntry()?.waitingCount ?? 0;
  return (
    <button type="button" role="menuitem" className="cp-menu__item" onClick={onSelect}>
      <PlusIcon size={ICON_SIZE.sm} />
      {label}
      <CollectReadyBadge count={waiting} />
    </button>
  );
}
