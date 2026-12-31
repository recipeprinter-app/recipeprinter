"use client";

import { useEffect, useState } from "react";
import { ICON_SIZE, TrashIcon } from "@/components/icons";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useBookKindWords } from "@/lib/bookKind";

export function PrintDialogs({
  showDeleteRecipeDialog,
  deleteItemTitle,
  deleteItemDescription,
  deletePrimaryLabel,
  deleteVerb = "Delete",
  sectionRecipeCount,
  onCancelDeleteRecipe,
  onConfirmDeleteRecipe,
  onConfirmDeleteSectionRecipes,
}: {
  showDeleteRecipeDialog: boolean;
  deleteItemTitle: string;
  deleteItemDescription: string;
  deletePrimaryLabel?: string;
  /** The title's verb. "Remove" for a book's optional pages, which come back
      from the page list; everything else is a Delete. */
  deleteVerb?: "Delete" | "Remove";
  sectionRecipeCount?: number;
  onCancelDeleteRecipe: () => void;
  onConfirmDeleteRecipe: () => void;
  onConfirmDeleteSectionRecipes?: () => void;
}) {
  const { say } = useBookKindWords();
  const [alsoDeleteSectionRecipes, setAlsoDeleteSectionRecipes] = useState(false);
  const showSectionRecipeCheckbox =
    sectionRecipeCount !== undefined && sectionRecipeCount > 0 && Boolean(onConfirmDeleteSectionRecipes);
  useEffect(() => {
    if (showDeleteRecipeDialog) setAlsoDeleteSectionRecipes(false);
  }, [showDeleteRecipeDialog, sectionRecipeCount]);

  function confirmDelete() {
    if (showSectionRecipeCheckbox && alsoDeleteSectionRecipes && onConfirmDeleteSectionRecipes) {
      onConfirmDeleteSectionRecipes();
      return;
    }
    onConfirmDeleteRecipe();
  }

  return (
    <>
      {/* The shared confirm, not a second one built on the panel above. */}
      <ConfirmDialog
        open={showDeleteRecipeDialog}
        title={`${deleteVerb} ${deleteItemTitle}?`}
        description={say(deleteItemDescription)}
        confirmLabel={say(deletePrimaryLabel ?? "Delete")}
        confirmIcon={<TrashIcon size={ICON_SIZE.md} />}
        autoFocusConfirm
        onCancel={onCancelDeleteRecipe}
        onConfirm={confirmDelete}
      >
        {showSectionRecipeCheckbox && (
          <label className="confirm-dialog__checkbox">
            <input
              type="checkbox"
              checked={alsoDeleteSectionRecipes}
              onChange={(event) => setAlsoDeleteSectionRecipes(event.target.checked)}
            />
            <span>
              Also delete the {sectionRecipeCount} recipe{sectionRecipeCount === 1 ? "" : "s"} in this chapter
            </span>
          </label>
        )}
      </ConfirmDialog>
      {/* The "switch back to recipe cards?" confirm lived here. It is gone:
          before a book is bought the switch is reversible exploration and has
          nothing to warn about, and once bought there is no switch at all —
          leaving is an explicit "New recipe cards" action that forks a
          separate project. See `renderModeSwitch` in app/print/page.tsx. */}
    </>
  );
}
