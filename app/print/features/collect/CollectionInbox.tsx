"use client";

import { useState } from "react";
import { Checkbox } from "@/components/Controls";
import { BookIcon, CheckIcon, ICON_SIZE, SpinnerIcon } from "@/components/icons";
import { RecipeSourceList } from "@/components/import/RecipeSourceList";
import { CollectionRecipeCard } from "@/app/print/features/collect/CollectionRecipeCard";
import { recipeFromSubmission, type ApproveOutcome, type CollectionSubmission, type Inbox } from "@/lib/book/collection";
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
  inbox,
  selected,
  onSelect,
  onOpen,
  onApprove,
  onRestore,
}: {
  inbox: Inbox;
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
      heading="Received recipes"
      countLabel={waiting.length > 0 ? `(${waiting.length})` : undefined}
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
      commitLabel={picked.length === 0 ? "Add recipes" : picked.length === 1 ? "Add 1 recipe" : `Add ${picked.length} recipes`}
      commitNote={error}
      committing={busy}
      queryText={query}
      onQueryChange={setQuery}
      searchable={waiting.length >= 10}
      searchId="collection-search"
      searchLabel="Search received recipes"
      fallbackIcon={BookIcon}
      emptyState={
        <p className="text-ink-soft">
          {decided.length > 0
            ? "Nothing new. Recipes people send show up here."
            : "No recipes yet. Share your link, and they'll show up here."}
        </p>
      }
      footer={
        decided.length > 0 ? (
          <div className="border-t border-line pt-cp-2">
            <button
              type="button"
              className="btn-ghost btn-compact"
              aria-expanded={showDecided}
              onClick={() => setShowDecided((open) => !open)}
            >
              {showDecided ? "Hide" : "Show"} added and declined ({decided.length})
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

/** One recipe someone sent, opened from the list: read it, then add or decline it. */
export function CollectionRecipeView({
  submission,
  includeNote,
  onIncludeNote,
  onApprove,
  onDecline,
  onDone,
}: {
  submission: CollectionSubmission;
  /** Their note joins the recipe's; kept by the dialog, so adding from the list keeps it too. */
  includeNote: boolean;
  onIncludeNote: (include: boolean) => void;
  onApprove: Approve;
  onDecline: (submission: CollectionSubmission) => Promise<void>;
  /** It is decided: back to the list. */
  onDone: () => void;
}) {
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(kind: "approve" | "decline") {
    if (busy) return;
    setBusy(kind);
    setError(null);
    const failure =
      kind === "approve"
        ? (await onApprove(submission)) === "failed" && "That didn't go in. Try again."
        : await onDecline(submission).then(
            () => false as const,
            () => "That didn't save. Try again.",
          );
    setBusy(null);
    if (failure) setError(failure);
    else onDone();
  }

  return (
    <>
      <div className="recipe-add-dialog__body flex flex-col gap-cp-3">
        <CollectionRecipeCard recipe={recipeFromSubmission(submission, { includeNote, photoUrls: [] })} />
        {submission.photoUrls.length > 0 ? (
          <div className="flex gap-cp-2">
            {submission.photoUrls.map((url, index) => (
              <a key={index} href={url} target="_blank" rel="noreferrer noopener" aria-label={`Photo ${index + 1}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-16 w-16 rounded-md border border-line object-cover" />
              </a>
            ))}
          </div>
        ) : null}
        {submission.note ? (
          <div className="rounded-lg border border-line p-cp-3">
            <p className="whitespace-pre-line text-cp-body">{submission.note}</p>
            <Checkbox
              className="mt-cp-2"
              label="Add this note to the recipe"
              checked={includeNote}
              onChange={(event) => onIncludeNote(event.target.checked)}
            />
          </div>
        ) : null}
      </div>
      <div className="recipe-add-dialog__footer">
        {error ? (
          <p role="alert" className="field-error mt-0">
            {error}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-cp-2">
          <button type="button" className="btn btn-secondary" disabled={Boolean(busy)} onClick={() => void decide("decline")}>
            {busy === "decline" ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
            Decline
          </button>
          <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={() => void decide("approve")}>
            {busy === "approve" ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
            Add to book
          </button>
        </div>
      </div>
    </>
  );
}
