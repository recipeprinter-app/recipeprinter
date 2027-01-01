"use client";

import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ICON_SIZE, PencilIcon } from "@/components/icons";
import { RecipeForm } from "@/app/c/RecipeForm";
import { ContributorDialog } from "@/app/c/ContributorDialog";
import { linesOf, recipeFacts, submissionFormComplete, type SubmissionForm } from "@/lib/book/collection";
import type { GuestRecipe } from "@/lib/book/guestRecipes";

export const INCOMPLETE = "Add a recipe name and at least one ingredient or step.";

/**
 * A recipe on the list, opened from its card: everything we read, and Edit to
 * correct it in the same window (Amelia, 2026-12-31). One with something
 * missing opens ready to type in. Nothing changes on the list until they save.
 */
export function GuestRecipeDialog({
  recipe,
  edit,
  problem,
  onSave,
  onClose,
}: {
  recipe: GuestRecipe;
  /** Opens on the form rather than what was read. */
  edit: boolean;
  /** Why it was opened for them, when it was. */
  problem: string | null;
  onSave: (form: SubmissionForm) => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(edit || !submissionFormComplete(recipe.form));
  const [form, setForm] = useState(recipe.form);
  const [error, setError] = useState(problem);
  const [discarding, setDiscarding] = useState(false);
  const fields = useRef<HTMLDivElement | null>(null);
  const pressedEdit = useRef(false);

  // The button pressed is gone, so the keyboard carries on from the form.
  useEffect(() => {
    if (editing && pressedEdit.current) fields.current?.focus();
  }, [editing]);

  function close(): false | void {
    if (JSON.stringify(form) !== JSON.stringify(recipe.form)) {
      setDiscarding(true);
      return false;
    }
    onClose();
  }

  return (
    <>
      <ContributorDialog title={editing ? "Edit recipe" : recipe.form.title.trim()} onClose={close}>
        {editing ? (
          <div ref={fields} tabIndex={-1} className="outline-none">
            <RecipeForm
              values={form}
              onChange={(next) => {
                setForm(next);
                setError(null);
              }}
              showNotes={Boolean(recipe.read?.note)}
            />
          </div>
        ) : (
          <WhatWeRead form={recipe.form} />
        )}
        <div className="sheet__footer">
          {error ? (
            <p role="alert" className="field-error mt-0">
              {error}
            </p>
          ) : null}
          {editing ? (
            <button
              type="button"
              className="btn btn-primary w-full"
              onClick={() => (submissionFormComplete(form) ? onSave(form) : setError(INCOMPLETE))}
            >
              Save changes
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary w-full"
              onClick={() => {
                pressedEdit.current = true;
                setEditing(true);
              }}
            >
              <PencilIcon size={ICON_SIZE.md} />
              Edit recipe
            </button>
          )}
        </div>
      </ContributorDialog>
      <ConfirmDialog
        open={discarding}
        title="Discard your changes?"
        description="This recipe will go back to how it was."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onCancel={() => setDiscarding(false)}
        onConfirm={onClose}
      />
    </>
  );
}

function WhatWeRead({ form }: { form: SubmissionForm }) {
  const facts = recipeFacts(form.time.trim(), form.servings);
  return (
    <div className="flex flex-col gap-cp-4 text-cp-body">
      {facts ? <p className="text-ink-soft">{facts}</p> : null}
      <Lines heading="Ingredients" lines={linesOf(form.ingredients)} />
      <Lines heading="Steps" lines={linesOf(form.steps)} numbered />
      <Lines heading="Notes" lines={linesOf(form.notes)} />
    </div>
  );
}

function Lines({ heading, lines, numbered = false }: { heading: string; lines: string[]; numbered?: boolean }) {
  if (lines.length === 0) return null;
  const List = numbered ? "ol" : "ul";
  return (
    <section>
      <h3 className="font-bold">{heading}</h3>
      <List className="mt-cp-2 flex flex-col gap-cp-2">
        {lines.map((line, index) => (
          <li key={index} className="break-words">
            {numbered && lines.length > 1 ? `${index + 1}. ${line}` : line}
          </li>
        ))}
      </List>
    </section>
  );
}
