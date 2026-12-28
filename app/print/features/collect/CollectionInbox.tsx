"use client";

import { useState, type ReactNode } from "react";
import { CollectionLinkBox } from "@/app/print/features/collect/CollectionLinkBox";
import { BookIcon, CheckIcon, ChevronDownIcon, ICON_SIZE } from "@/components/icons";
import { RecipeSourceList } from "@/components/import/RecipeSourceList";
import type { ApproveOutcome, CollectionSubmission, Inbox, RecipeCollection } from "@/lib/book/collection";
import { allSelectableSelected, toggleSelection } from "@/lib/importSelection";
import { filterImportSummaries, importSearchText, type ImportSummary } from "@/lib/importSummary";

type Approve = (submission: CollectionSubmission) => Promise<ApproveOutcome>;

/** Nothing here is in the book yet: what is moves to the decided ones. */
const NONE: ReadonlySet<string> = new Set();

/**
 * What people have sent, in the list every recipe picker shares (Paprika,
 * CookPilot): tick the ones to keep and add them together, or open one to read
 * it first (Amelia, 2026-12-28). What was already decided
 * folds away underneath, where a declined recipe can be brought back. All of
 * it still works when collecting is paused.
 */
export function CollectionInbox({
  collection,
  inbox,
  headingAction,
  selected,
  onSelect,
  onOpen,
  onApprove,
  onRestore,
}: {
  collection: RecipeCollection;
  inbox: Inbox;
  /** Beside the count: the way into the collection's settings. */
  headingAction: ReactNode;
  /** Ids ticked; the dialog keeps them while a recipe is open to read. */
  selected: ReadonlySet<string>;
  onSelect: (next: Set<string>) => void;
  onOpen: (submission: CollectionSubmission) => void;
  onApprove: Approve;
  onRestore: (submission: CollectionSubmission) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDecided, setShowDecided] = useState(false);
  const [query, setQuery] = useState("");
  const { waiting } = inbox;
  const decided = [...inbox.added, ...inbox.declined];
  const added = new Set(inbox.added.map((s) => s.id));
  const picked = waiting.filter((s) => selected.has(s.id));
  const pickedIds = new Set(picked.map((s) => s.id));
  const rows = filterImportSummaries(waiting.map(submissionSummary), query);
  const allPicked = allSelectableSelected(rows, NONE, pickedIds);

  function select(next: Set<string>) {
    setError(null);
    onSelect(next);
  }

  function toggleAll() {
    // What is on screen, as the other pickers do: ticks under another search stay.
    const shown = rows.map((row) => row.queueId);
    select(new Set(allPicked ? [...pickedIds].filter((id) => !shown.includes(id)) : [...pickedIds, ...shown]));
  }

  async function addPicked() {
    if (busy) return;
    setBusy(true);
    setError(null);
    for (const [index, submission] of picked.entries()) {
      // One that fails stops the rest, still ticked: whatever refused it (the
      // connection, a full book) would refuse the next one too.
      if ((await onApprove(submission)) === "failed") {
        const left = picked.length - index;
        setError(`${left === 1 ? "1 recipe" : `${left} recipes`} didn't go in. Try again.`);
        break;
      }
    }
    setBusy(false);
  }

  return (
    <RecipeSourceList
      heading={
        waiting.length === 0
          ? "Recipes to review"
          : `${waiting.length} ${waiting.length === 1 ? "recipe" : "recipes"} to review`
      }
      headingAction={headingAction}
      summaries={rows}
      addedIds={NONE as Set<string>}
      selectedIds={pickedIds}
      allSelectableSelected={allPicked}
      onToggle={(row) => {
        if (!busy) select(toggleSelection(pickedIds, row.queueId));
      }}
      onToggleAll={toggleAll}
      onOpen={(row) => onOpen(waiting.find((s) => s.id === row.id)!)}
      onCommit={() => void addPicked()}
      commitLabel="Add to cookbook"
      commitNote={error}
      committing={busy}
      queryText={query}
      onQueryChange={setQuery}
      searchable={waiting.length >= 10}
      searchId="collection-search"
      searchLabel="Search recipes to review"
      fallbackIcon={BookIcon}
      emptyState={
        decided.length > 0 ? (
          <p className="text-ink-soft">Nothing new. Recipes people send show up here.</p>
        ) : (
          // Nobody has sent one yet, as when it was only just made: the link is the next step.
          <div className="flex flex-col gap-cp-3">
            <p className="text-ink-soft">No recipes yet. Share your link, and they&apos;ll show up here.</p>
            <CollectionLinkBox collection={collection} />
          </div>
        )
      }
      footer={
        decided.length > 0 ? (
          <div>
            <button
              type="button"
              className="flex min-h-[44px] w-full items-center justify-between gap-cp-3 text-left text-cp-caption text-ink-soft"
              aria-expanded={showDecided}
              onClick={() => setShowDecided((open) => !open)}
            >
              Previously reviewed ({decided.length})
              <ChevronDownIcon size={ICON_SIZE.md} className={showDecided ? "rotate-180" : ""} />
            </button>
            {showDecided ? (
              <ul className="divide-y divide-line">
                {decided.map((submission) => (
                  <li key={submission.id} className="flex min-h-[44px] items-center justify-between gap-cp-3 py-cp-2">
                    <span className="min-w-0 truncate text-cp-body">
                      {submission.recipe.title}
                      <span className="text-ink-soft"> from {submission.contributorName}</span>
                    </span>
                    {added.has(submission.id) ? (
                      <span className="inline-flex shrink-0 items-center gap-1 text-cp-caption text-ink-soft">
                        <CheckIcon size={ICON_SIZE.sm} /> Added
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn-ghost btn-compact shrink-0"
                        onClick={() => void onRestore(submission).catch(() => setError("That didn't save. Try again."))}
                      >
                        Bring back
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null
      }
    />
  );
}

/** A sent recipe as a row in the shared list. */
function submissionSummary(submission: CollectionSubmission): ImportSummary {
  const { title } = submission.recipe;
  return {
    id: submission.id,
    queueId: submission.id,
    title,
    imageURL: submission.photoUrls[0],
    caption: `From ${submission.contributorName}${submission.note ? " · left a note" : ""}`,
    searchText: importSearchText(title, submission.contributorName),
  };
}
