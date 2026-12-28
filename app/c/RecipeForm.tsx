"use client";

import { useId } from "react";
import type { SubmissionForm } from "@/lib/book/collection";

/**
 * A recipe as a plain form: what a contributor checks before sending it in.
 * One line per ingredient or step, because that is how people write recipes
 * down. Not the card's editor: a contributor has no book. The organizer edits
 * an approved recipe in the book like any other (lib/book/collection.ts has
 * how the form becomes the recipe sent).
 */

export function RecipeForm({
  values,
  onChange,
  disabled = false,
  showNotes = false,
}: {
  values: SubmissionForm;
  /** The recipe came with notes of its own: show them, so they can come out. */
  showNotes?: boolean;
  onChange: (next: SubmissionForm) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const set = (key: keyof SubmissionForm) => (event: { target: { value: string } }) =>
    onChange({ ...values, [key]: event.target.value });
  return (
    <div className="flex flex-col gap-cp-4">
      <div>
        <label className="field-label" htmlFor={`${id}-title`}>
          Recipe name
        </label>
        <input
          id={`${id}-title`}
          className="field bg-card"
          value={values.title}
          onChange={set("title")}
          disabled={disabled}
          maxLength={200}
          autoComplete="off"
        />
      </div>
      <div>
        <label className="field-label" htmlFor={`${id}-ingredients`}>
          Ingredients
        </label>
        <textarea
          id={`${id}-ingredients`}
          className="field bg-card"
          rows={6}
          value={values.ingredients}
          onChange={set("ingredients")}
          disabled={disabled}
          placeholder={"One per line\n2 cups flour\n1 tsp salt"}
        />
      </div>
      <div>
        <label className="field-label" htmlFor={`${id}-steps`}>
          Steps
        </label>
        <textarea
          id={`${id}-steps`}
          className="field bg-card"
          rows={6}
          value={values.steps}
          onChange={set("steps")}
          disabled={disabled}
          placeholder="One step per line"
        />
      </div>
      <div className="grid grid-cols-2 gap-cp-3">
        <div>
          <label className="field-label" htmlFor={`${id}-servings`}>
            Serves
          </label>
          <input
            id={`${id}-servings`}
            className="field bg-card"
            value={values.servings}
            onChange={set("servings")}
            disabled={disabled}
            maxLength={40}
            inputMode="text"
          />
        </div>
        <div>
          <label className="field-label" htmlFor={`${id}-time`}>
            Time
          </label>
          <input
            id={`${id}-time`}
            className="field bg-card"
            value={values.time}
            onChange={set("time")}
            disabled={disabled}
            maxLength={40}
            placeholder="45 min"
          />
        </div>
      </div>
      {showNotes ? (
        <div>
          <label className="field-label" htmlFor={`${id}-notes`}>
            Notes in this recipe
          </label>
          <textarea
            id={`${id}-notes`}
            className="field bg-card"
            rows={3}
            value={values.notes}
            onChange={set("notes")}
            disabled={disabled}
          />
        </div>
      ) : null}
    </div>
  );
}
