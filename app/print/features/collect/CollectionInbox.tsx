"use client";

import { useState } from "react";
import { CollectionLinkBox } from "@/app/print/features/collect/CollectionLinkBox";
import { BookIcon, ChevronDownIcon, ICON_SIZE } from "@/components/icons";
import { RecipeSourceList } from "@/components/import/RecipeSourceList";
import type { ApproveOutcome, CollectionSubmission, Inbox, RecipeCollection } from "@/lib/book/collection";
import { CONTRIBUTED } from "@/lib/collectionPrivacy";
import { allSelectableSelected, toggleSelection } from "@/lib/importSelection";
import { filterImportSummaries, importSearchText, type ImportSummary } from "@/lib/importSummary";

type Approve = (submission: CollectionSubmission) => Promise<ApproveOutcome>;

/** Nothing here is in the book yet: what is leaves the list. */
const NONE: ReadonlySet<string> = new Set();

/**
 * What people have sent, in the list every recipe picker shares (Paprika,
 * CookPilot): tick the ones to keep and add them together, or open one to read
 * it first (Amelia, 2026-12-28). One that was added is in the book, so it isn't
 * shown again; declined ones fold away underneath, to bring back. All of it
 * still works when collecting is paused.
 */
export function CollectionInbox({
  collection,
  canCollect,
  inbox,
  selected,
  onSelect,
  onOpen,
  onApprove,
  onAdded,
  onRestore,
}: {
  collection: RecipeCollection;
  /** Its link takes recipes, so there is one to share. */
  canCollect: boolean;
  inbox: Inbox;
  /** Ids ticked; the dialog keeps them while a recipe is open to read. */
  selected: ReadonlySet<string>;
  onSelect: (next: Set<string>) => void;
  onOpen: (submission: CollectionSubmission) => void;
  onApprove: Approve;
  /** Everything ticked is in the book. */
  onAdded: () => void;
  onRestore: (submission: CollectionSubmission) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDeclined, setShowDeclined] = useState(false);
  const [query, setQuery] = useState("");
  const { waiting } = inbox;
  const { declined } = inbox;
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
    let failed = false;
    for (const [index, submission] of picked.entries()) {
      // One that fails stops the rest, still ticked: whatever refused it (the
      // connection, a full book) would refuse the next one too.
      if ((await onApprove(submission)) === "failed") {
        const left = picked.length - index;
        setError(`${left === 1 ? "1 recipe" : `${left} recipes`} didn't go in. Try again.`);
        failed = true;
        break;
      }
    }
    setBusy(false);
    if (!failed) onAdded();
  }

  return (
    <RecipeSourceList
      heading={
        waiting.length === 0
          ? "Recipes to review"
          : `${waiting.length} ${waiting.length === 1 ? "recipe" : "recipes"} to review`
      }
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
        !canCollect ? (
          <p className="text-ink-soft">No recipes waiting.</p>
        ) : declined.length + inbox.added.length > 0 ? (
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
        declined.length > 0 ? (
          <div>
            {/* With nothing to review there is no Add button to say it beside. */}
            {error && waiting.length === 0 ? (
              <p role="alert" className="field-error">
                {error}
              </p>
            ) : null}
            <button
              type="button"
              className="flex min-h-[44px] w-full items-center justify-between gap-cp-3 text-left text-cp-caption text-ink-soft"
              aria-expanded={showDeclined}
              onClick={() => setShowDeclined((open) => !open)}
            >
              Declined recipes ({declined.length})
              <ChevronDownIcon size={ICON_SIZE.md} className={showDeclined ? "rotate-180" : ""} />
            </button>
            {showDeclined ? (
              <ul className="divide-y divide-line">
                {declined.map((submission) => (
                  <li key={submission.id} className="flex min-h-[44px] items-center justify-between gap-cp-3 py-cp-2">
                    <span className="min-w-0 truncate text-cp-body">
                      {submission.recipe.title}
                      <span className="text-ink-soft"> from <span {...CONTRIBUTED}>{submission.contributorName}</span></span>
                    </span>
                    <button
                      type="button"
                      className="btn-ghost btn-compact shrink-0"
                      onClick={() => void onRestore(submission).catch(() => setError("That didn't save. Try again."))}
                    >
                      Bring back
                    </button>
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
    contributed: true,
    caption: (
      <>
        From <span {...CONTRIBUTED}>{submission.contributorName}</span>
        {submission.note ? " · left a note" : null}
      </>
    ),
    searchText: importSearchText(title, submission.contributorName),
  };
}
