"use client";

import { useEffect, useId, useRef } from "react";
import { IconButton } from "@/components/Controls";
import { ICON_SIZE, SpinnerIcon, TrashIcon } from "@/components/icons";
import { RecipeForm } from "@/app/c/RecipeForm";
import { guestRecipeSummary, type GuestRecipe } from "@/lib/book/guestRecipes";

/** One recipe about to be sent: its name and size, opened to check or fix it. */
export function GuestRecipeRow({
  recipe,
  open,
  onToggle,
  onChange,
  onRemove,
  noteInside,
  error,
  disabled,
}: {
  recipe: GuestRecipe;
  open: boolean;
  onToggle: () => void;
  onChange: (changes: Partial<GuestRecipe>) => void;
  onRemove: () => void;
  /** With several recipes, each has its own memory; with one, the page asks. */
  noteInside: boolean;
  error?: string | null;
  disabled: boolean;
}) {
  const id = useId();
  const title = recipe.form.title.trim() || "Your recipe";

  return (
    <li className="rounded-xl border border-line bg-card">
      <div className="flex items-center gap-cp-3 p-cp-3 pl-cp-4">
        {recipe.photos[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={recipe.photos[0]} alt="" className="h-11 w-11 shrink-0 rounded-md object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          {recipe.status === "reading" ? (
            <p className="flex items-center gap-cp-2 text-ink-soft" role="status">
              <SpinnerIcon size={ICON_SIZE.md} /> Reading {recipe.label}…
            </p>
          ) : (
            <>
              <p className="truncate font-bold">{title}</p>
              <p className="text-cp-caption text-ink-soft">{guestRecipeSummary(recipe.form)}</p>
            </>
          )}
        </div>
        {recipe.status === "ready" ? (
          <button
            type="button"
            className="btn-ghost btn-compact shrink-0"
            aria-expanded={open}
            aria-controls={`${id}-form`}
            disabled={disabled}
            onClick={onToggle}
          >
            {open ? "Close" : "Edit"}
          </button>
        ) : null}
        <IconButton aria-label={`Remove ${title}`} disabled={disabled} onClick={onRemove}>
          <TrashIcon size={ICON_SIZE.md} />
        </IconButton>
      </div>
      {open && recipe.status === "ready" ? (
        <div id={`${id}-form`} className="flex flex-col gap-cp-4 border-t border-line p-cp-4">
          <p className="text-cp-body text-ink-soft">
            {recipe.notice ?? "Here's what we read. Fix anything that's off, then send it."}
          </p>
          <RecipeForm
            values={recipe.form}
            onChange={(form) => onChange({ form })}
            showNotes={Boolean(recipe.read?.note)}
            disabled={disabled}
          />
          {noteInside ? (
            <MemoryField value={recipe.note} onChange={(note) => onChange({ note })} disabled={disabled} />
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="field-error px-cp-4 pb-cp-3">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function MemoryField({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement | null>(null);
  // One line until there is more than that to say, then as tall as what's in it.
  useEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = "";
    // Not laid out yet (the organizer's preview, hidden on a phone): one line.
    if (box.scrollHeight) box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`;
  }, [value]);
  return (
    <div>
      <label className="field-label" htmlFor={id}>
        A memory or note (optional)
      </label>
      <textarea
        id={id}
        ref={field}
        className="field block !min-h-0 !resize-none overflow-hidden bg-card"
        rows={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={1000}
        placeholder="Tell us why this recipe is special"
        disabled={disabled}
      />
    </div>
  );
}
