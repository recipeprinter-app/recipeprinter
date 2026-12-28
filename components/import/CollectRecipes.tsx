"use client";

import { ChevronRightIcon, ICON_SIZE, UsersIcon } from "@/components/icons";
import { ProBadge } from "@/components/ProBadge";
import { useCollectRecipesEntry } from "@/components/import/CollectRecipesContext";

const readyLabel = (count: number) => `${count} ${count === 1 ? "recipe" : "recipes"} ready`;

/**
 * Collect recipes under Add recipes' Add button (Amelia, 2026-12-28), in one
 * of three states: an invitation until the book has a collection, then the way
 * back to it, saying so when recipes are waiting. Nothing outside a cookbook.
 */
export function CollectRecipesCard() {
  const collect = useCollectRecipesEntry();
  if (!collect) return null;
  const { open, started, locked, waitingCount } = collect;
  return (
    <button
      type="button"
      onClick={open}
      className="mt-cp-4 flex w-full items-center gap-cp-3 rounded bg-[var(--cp-surface-muted)] p-cp-3 text-left"
    >
      <UsersIcon size={ICON_SIZE.lg} className="flex-shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-cp-2 gap-y-cp-1 text-cp-body font-bold leading-snug">
          {started ? "Your recipe collection" : "Collect recipes from others"}
          {locked && <ProBadge variant="inline" plan="studio" tooltip="Collecting recipes is part of Studio" />}
          {started && waitingCount > 0 && <span className="collect-count">{readyLabel(waitingCount)}</span>}
        </span>
        <span className="block text-cp-caption text-ink-soft">
          {started ? "Review recipes and manage your sharing link." : "Share a link so anyone can send you recipes."}
        </span>
      </span>
      <ChevronRightIcon size={ICON_SIZE.md} className="flex-shrink-0 text-brand" />
    </button>
  );
}

/** How many wait, beside an Add recipes button's words (or in the corner of
    the phone's tile, whose words sit under its icon), while any wait. */
export function CollectWaitingBadge({ corner = false }: { corner?: boolean }) {
  const waitingCount = useCollectRecipesEntry()?.waitingCount ?? 0;
  if (waitingCount === 0) return null;
  return (
    <>
      <span className={`collect-count ${corner ? "collect-count--corner" : "collect-count--inline"}`} aria-hidden>
        {waitingCount > 99 ? "99+" : waitingCount}
      </span>
      <span className="sr-only">{readyLabel(waitingCount)}</span>
    </>
  );
}
