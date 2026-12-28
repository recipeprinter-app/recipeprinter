"use client";

import { ArrowRightIcon, ChevronRightIcon, ICON_SIZE, UsersIcon } from "@/components/icons";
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
  const { open, started, waitingCount } = collect;
  return (
    <button
      type="button"
      onClick={open}
      className={`mt-cp-4 flex w-full gap-cp-3 rounded-xl bg-page p-cp-3 text-left ${started ? "items-center" : "items-start"}`}
    >
      <UsersIcon size={ICON_SIZE.lg} className="flex-shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-cp-2 gap-y-cp-1 text-cp-body font-bold leading-snug">
          {started ? "Your recipe collection" : "Making a cookbook together?"}
          {started && waitingCount > 0 && <span className="collect-count">{readyLabel(waitingCount)}</span>}
        </span>
        <span className="block text-cp-caption text-ink-soft">
          {started ? "View submissions and manage your sharing link." : "Share a link so others can send you their recipes."}
        </span>
        {!started && (
          <span className="mt-cp-1 flex items-center gap-cp-1 text-cp-caption font-bold text-brand-ink">
            Collect recipes
            <ArrowRightIcon size={ICON_SIZE.sm} />
          </span>
        )}
      </span>
      {started && <ChevronRightIcon size={ICON_SIZE.md} className="flex-shrink-0 text-ink-soft" />}
    </button>
  );
}

/** How many wait, on the corner of an Add recipes button, while any wait. */
export function CollectWaitingBadge() {
  const waitingCount = useCollectRecipesEntry()?.waitingCount ?? 0;
  if (waitingCount === 0) return null;
  return (
    <>
      <span className="collect-count collect-count--corner" aria-hidden>
        {waitingCount > 99 ? "99+" : waitingCount}
      </span>
      <span className="sr-only">{readyLabel(waitingCount)}</span>
    </>
  );
}
