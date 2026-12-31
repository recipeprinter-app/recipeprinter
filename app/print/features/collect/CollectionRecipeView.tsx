"use client";

import { useState } from "react";
import { Checkbox } from "@/components/Controls";
import { ICON_SIZE, SpinnerIcon } from "@/components/icons";
import { recipeFacts, type ApproveOutcome, type CollectionSubmission } from "@/lib/book/collection";
import { CONTRIBUTED, CONTRIBUTED_PHOTO } from "@/lib/collectionPrivacy";
import { ingredientText } from "@/lib/recipeCardLayout";

/** "From Carol · 45 min · Serves 6", under the recipe's name. */
export function SubmissionFacts({ submission: { recipe, contributorName } }: { submission: CollectionSubmission }) {
  const facts = recipeFacts(recipe.totalTime || recipe.cookTime || recipe.prepTime, String(recipe.servings ?? ""));
  return (
    <>
      From <span {...CONTRIBUTED}>{contributorName}</span>
      {facts ? ` · ${facts}` : null}
    </>
  );
}

/** Lines in the runs they were sent in, each under its own section heading. */
function inSections<T extends { section?: string }>(lines: readonly T[] = []): Array<{ section: string; lines: T[] }> {
  const runs: Array<{ section: string; lines: T[] }> = [];
  for (const line of lines) {
    const section = line.section?.trim() ?? "";
    const last = runs[runs.length - 1];
    if (last && last.section === section) last.lines.push(line);
    else runs.push({ section, lines: [line] });
  }
  return runs;
}

/**
 * One recipe someone sent, opened from the list to decide on: what they sent,
 * all of it, as plain text rather than as a printed card (Amelia, 2026-12-28).
 * Its name and who sent it are the window's heading.
 */
export function CollectionRecipeView({
  submission,
  includeNote,
  onIncludeNote,
  onApprove,
  onDecline,
  onAdded,
  onDeclined,
}: {
  submission: CollectionSubmission;
  /** Their note joins the recipe's; kept by the dialog, so adding from the list keeps it too. */
  includeNote: boolean;
  onIncludeNote: (include: boolean) => void;
  onApprove: (submission: CollectionSubmission) => Promise<ApproveOutcome>;
  onDecline: (submission: CollectionSubmission) => Promise<void>;
  /** In the book: nothing left to do here. */
  onAdded: () => void;
  onDeclined: () => void;
}) {
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { recipe, note, photoUrls, contributorName } = submission;
  const ingredients = inSections(recipe.ingredients);
  const steps = inSections(recipe.instructions);
  const notes = [recipe.description, recipe.note].map((text) => text?.trim()).filter(Boolean);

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
    else if (kind === "approve") onAdded();
    else onDeclined();
  }

  return (
    <>
      <div className="recipe-add-dialog__body flex flex-col gap-cp-5 text-cp-body">
        {ingredients.length > 0 ? (
          <section>
            <h3 className="field-label">Ingredients</h3>
            {ingredients.map((run, index) => (
              <div key={index}>
                {run.section ? <h4 className="mb-cp-1 mt-cp-3 text-cp-caption font-bold text-ink-soft">{run.section}</h4> : null}
                <ul className="list-disc space-y-cp-1 pl-cp-5">
                  {run.lines.map((line, at) => (
                    <li key={at}>{ingredientText(line)}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}
        {steps.length > 0 ? (
          <section>
            <h3 className="field-label">Steps</h3>
            {steps.map((run, index) => (
              <div key={index}>
                {run.section ? <h4 className="mb-cp-1 mt-cp-3 text-cp-caption font-bold text-ink-soft">{run.section}</h4> : null}
                <ol className="list-decimal space-y-cp-1 pl-cp-5">
                  {run.lines.map((line, at) => (
                    <li key={at}>{line.text}</li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        ) : null}
        {notes.length > 0 ? (
          <section>
            <h3 className="field-label">Notes</h3>
            <p className="whitespace-pre-line">{notes.join("\n\n")}</p>
          </section>
        ) : null}
        {note ? (
          <section>
            <h3 className="field-label">
              Message from <span {...CONTRIBUTED}>{contributorName}</span>
            </h3>
            <p className="whitespace-pre-line" {...CONTRIBUTED}>{note}</p>
            <Checkbox
              className="mt-cp-2"
              label="Add this to the recipe's notes"
              checked={includeNote}
              onChange={(event) => onIncludeNote(event.target.checked)}
            />
          </section>
        ) : null}
        {photoUrls.length > 0 ? (
          <section>
            <h3 className="field-label">{photoUrls.length === 1 ? "Submitted photo" : "Submitted photos"}</h3>
            <div className="flex flex-wrap items-start gap-cp-2">
              {photoUrls.map((url, index) => (
                <a
                  key={index}
                  href={url}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label={`Open photo ${index + 1}`}
                  {...CONTRIBUTED}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" {...CONTRIBUTED_PHOTO} className="pointer-events-none max-h-[140px] max-w-full rounded-lg border border-line" />
                </a>
              ))}
            </div>
          </section>
        ) : null}
      </div>
      <div className="recipe-add-dialog__footer">
        {error ? (
          <p role="alert" className="field-error mb-cp-3 mt-0">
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
            Add to cookbook
          </button>
        </div>
      </div>
    </>
  );
}
