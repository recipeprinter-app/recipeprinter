"use client";

import { useId, type ReactNode } from "react";
import type { SubmissionForm } from "@/lib/book/collection";

/**
 * A recipe as a plain form: what a contributor checks before sending it in.
 * Laid out as the recipe card they'd print (Amelia, 2026-12-28): its name over
 * time and servings, the photo beside them, then ingredients left of the
 * steps. A phone stacks them in that order. One line per ingredient or step,
 * because that is how people write recipes down. The organizer edits an
 * approved recipe in the book like any other (lib/book/collection.ts has how
 * the form becomes the recipe sent).
 */
export function RecipeForm({
  values,
  onChange,
  photo,
  showNotes = false,
}: {
  values: SubmissionForm;
  onChange: (next: SubmissionForm) => void;
  /** The dish photo's own field. */
  photo: ReactNode;
  /** The recipe came with notes of its own: show them, so they can come out. */
  showNotes?: boolean;
}) {
  const id = useId();
  const set = (key: keyof SubmissionForm) => (event: { target: { value: string } }) =>
    onChange({ ...values, [key]: event.target.value });
  return (
    <div className="flex flex-col gap-cp-4">
      <div className="grid gap-cp-4 sm:grid-cols-[minmax(0,1fr)_200px]">
        <div className="flex flex-col gap-cp-4">
          <div>
            <label className="field-label" htmlFor={`${id}-title`}>
              Recipe name
            </label>
            <input
              id={`${id}-title`}
              className="field bg-card font-bold"
              value={values.title}
              onChange={set("title")}
              maxLength={200}
              autoComplete="off"
            />
          </div>
          <div className="grid grid-cols-2 gap-cp-3">
            <div>
              <label className="field-label" htmlFor={`${id}-time`}>
                Time
              </label>
              <input
                id={`${id}-time`}
                className="field bg-card"
                value={values.time}
                onChange={set("time")}
                maxLength={40}
                placeholder="45 min"
              />
            </div>
            <div>
              <label className="field-label" htmlFor={`${id}-servings`}>
                Serves
              </label>
              <input
                id={`${id}-servings`}
                className="field bg-card"
                value={values.servings}
                onChange={set("servings")}
                maxLength={40}
                placeholder="4"
              />
            </div>
          </div>
        </div>
        {photo}
      </div>
      <div className="grid gap-cp-4 sm:grid-cols-[2fr_3fr]">
        <div>
          <label className="field-label" htmlFor={`${id}-ingredients`}>
            Ingredients
          </label>
          <textarea
            id={`${id}-ingredients`}
            className="field block bg-card"
            rows={8}
            value={values.ingredients}
            onChange={set("ingredients")}
            placeholder={"One per line\n2 cups flour\n1 tsp salt"}
          />
        </div>
        <div>
          <label className="field-label" htmlFor={`${id}-steps`}>
            Steps
          </label>
          <textarea
            id={`${id}-steps`}
            className="field block bg-card"
            rows={8}
            value={values.steps}
            onChange={set("steps")}
            placeholder="One step per line"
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
            className="field block bg-card"
            rows={3}
            value={values.notes}
            onChange={set("notes")}
          />
        </div>
      ) : null}
    </div>
  );
}
