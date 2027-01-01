"use client";

import { useEffect, useRef } from "react";
import { ChevronRightIcon, ICON_SIZE, SpinnerIcon, UsersIcon } from "@/components/icons";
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
  const button = useRef<HTMLButtonElement>(null);
  const left = useRef(false);
  const away = Boolean(collect?.page);
  // Back from the collection, the keyboard returns to the card it left by.
  useEffect(() => {
    if (!away && left.current) button.current?.focus();
    left.current = away;
  }, [away]);
  // Add recipes closed while it was still opening: it doesn't open later.
  const cancel = useRef<(() => void) | null>(null);
  cancel.current = collect?.opening ? collect.close : null;
  const drawn = useRef(false);
  useEffect(() => {
    drawn.current = true;
    return () => {
      drawn.current = false;
      // Asked a moment later: drawn again at once, it was never closed.
      queueMicrotask(() => {
        if (!drawn.current) cancel.current?.();
      });
    };
  }, []);
  if (!collect) return null;
  const { open, opening, started, locked, waitingCount } = collect;
  // Without Studio, recipes already sent are still theirs to add, so that is
  // what it offers, uncrowned (Amelia, 2027-01-01).
  const onlyReview = locked && waitingCount > 0;
  return (
    <div className="collect-card-row">
      <button
        ref={button}
        type="button"
        onClick={open}
        aria-busy={opening || undefined}
        className="-mx-cp-2 flex w-[calc(100%+2*var(--cp-space-2))] items-center gap-cp-3 rounded p-cp-2 text-left transition-colors hover:bg-[var(--cp-surface-muted)]"
      >
        <UsersIcon size={ICON_SIZE.lg} className="flex-shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-cp-2 gap-y-cp-1 text-cp-body font-bold leading-snug">
            {onlyReview ? "See submissions" : started ? "Collected recipes" : "Collect recipes from others"}
            {!started && <CollectNewBadge locked={locked} />}
            {started && locked && !onlyReview && <ProBadge variant="inline" plan="studio" tooltip="Collecting recipes is part of Studio" />}
            {started && <CollectReadyBadge count={waitingCount} />}
          </span>
          <span className="block text-cp-caption text-ink-soft">
            {opening
              ? "Opening…"
              : onlyReview
              ? "Add the recipes people sent you."
              : !started
                ? "Share a link so anyone can send you recipes."
                : locked
                  ? "Your link is paused."
                  : "Review recipes and manage your sharing link."}
          </span>
        </span>
        {opening ? (
          <SpinnerIcon size={ICON_SIZE.md} className="flex-shrink-0 text-brand" />
        ) : (
          <ChevronRightIcon size={ICON_SIZE.md} className="flex-shrink-0 text-brand" />
        )}
      </button>
    </div>
  );
}

/** Beside its name until this book has a collection, one chip holding the crown
    too for anyone who needs Studio (Amelia, 2027-01-01). */
function CollectNewBadge({ locked }: { locked: boolean }) {
  return (
    <span className="new-badge">
      New
      {locked && <ProBadge variant="inline" plan="studio" tooltip="Collecting recipes is part of Studio" />}
    </span>
  );
}

/** How many wait, in words, beside the name of what they wait in. */
export function CollectReadyBadge({ count }: { count: number }) {
  return count > 0 ? <span className="collect-count">{readyLabel(count)}</span> : null;
}

/** The same on a cookbook in Projects, beside how many recipes it holds. */
export function CollectNewRecipesBadge({ count }: { count: number }) {
  return count > 0 ? <span className="collect-count">{`${count} new ${count === 1 ? "recipe" : "recipes"}`}</span> : null;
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
