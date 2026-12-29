"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RecipeForm } from "@/app/c/RecipeForm";
import { ContributorDialog } from "@/app/c/ContributorDialog";
import { submissionFormComplete, type SubmissionForm } from "@/lib/book/collection";
import type { GuestRecipe } from "@/lib/book/guestRecipes";

export const INCOMPLETE = "Add a recipe name and at least one ingredient or step.";

/** A recipe on the list, to correct. Nothing changes there until they save. */
export function EditRecipeDialog({
  recipe,
  problem,
  onSave,
  onClose,
}: {
  recipe: GuestRecipe;
  /** Why it was opened for them, when it was. */
  problem: string | null;
  onSave: (form: SubmissionForm) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState(recipe.form);
  const [error, setError] = useState(problem);
  const [discarding, setDiscarding] = useState(false);

  function close(): false | void {
    if (JSON.stringify(form) !== JSON.stringify(recipe.form)) {
      setDiscarding(true);
      return false;
    }
    onClose();
  }

  return (
    <>
      <ContributorDialog title="Edit recipe" onClose={close}>
        <RecipeForm
          values={form}
          onChange={(next) => {
            setForm(next);
            setError(null);
          }}
          showNotes={Boolean(recipe.read?.note)}
        />
        <div className="sheet__footer">
          {error ? (
            <p role="alert" className="field-error mt-0">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary min-h-[44px] w-full"
            onClick={() => (submissionFormComplete(form) ? onSave(form) : setError(INCOMPLETE))}
          >
            Save changes
          </button>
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
