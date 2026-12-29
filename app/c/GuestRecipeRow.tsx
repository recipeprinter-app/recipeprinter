"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconButton } from "@/components/Controls";
import { ICON_SIZE, ImageIcon, PencilIcon, SpinnerIcon, TrashIcon, XIcon } from "@/components/icons";
import { RecipeForm } from "@/app/c/RecipeForm";
import { guestRecipeSummary, type GuestRecipe } from "@/lib/book/guestRecipes";

/** A recipe to check before it joins the list, or to edit once it has. */
export function GuestRecipeForm({
  recipe,
  onChange,
  onAddPhoto,
}: {
  recipe: GuestRecipe;
  onChange: (changes: Partial<GuestRecipe>) => void;
  /** Answers what went wrong with the photo, if anything did. */
  onAddPhoto: (file: File) => Promise<string | null>;
}) {
  if (recipe.status === "reading") {
    return (
      <p className="flex items-center gap-cp-2 text-ink-soft" role="status">
        <SpinnerIcon size={ICON_SIZE.md} /> Reading {recipe.label}…
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-cp-4">
      {recipe.notice ? <p className="text-cp-body text-ink-soft">{recipe.notice}</p> : null}
      <RecipeForm
        values={recipe.form}
        onChange={(form) => onChange({ form })}
        showNotes={Boolean(recipe.read?.note)}
        photo={
          <DishPhotoField
            value={recipe.dishPhoto}
            adding={Boolean(recipe.addingPhoto)}
            onAdd={onAddPhoto}
            onRemove={() => onChange({ dishPhoto: null })}
          />
        }
      />
      <MemoryField value={recipe.note} onChange={(note) => onChange({ note })} />
    </div>
  );
}

/** One on the list to send: its name and facts, to edit or take out (Amelia, 2026-12-28). */
export function GuestRecipeRow({
  recipe,
  onEdit,
  onRemove,
  error,
  disabled,
}: {
  recipe: GuestRecipe;
  onEdit: () => void;
  onRemove: () => void;
  error?: string | null;
  disabled: boolean;
}) {
  const title = recipe.form.title.trim() || "Your recipe";
  return (
    <li className="py-cp-2">
      <div className="flex min-h-[44px] items-center gap-cp-1">
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{title}</p>
          <p className="text-cp-caption text-ink-soft">{guestRecipeSummary(recipe.form)}</p>
        </div>
        <IconButton className="border-transparent" aria-label={`Edit ${title}`} disabled={disabled} onClick={onEdit}>
          <PencilIcon size={ICON_SIZE.md} />
        </IconButton>
        <IconButton
          className="-mr-cp-2 border-transparent"
          aria-label={`Remove ${title}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <XIcon size={ICON_SIZE.md} />
        </IconButton>
      </div>
      {error ? (
        <p role="alert" className="field-error mt-0">
          {error}
        </p>
      ) : null}
    </li>
  );
}

/** Their picture of the dish, drawn like the collection's own cover photo field. */
function DishPhotoField({
  value,
  adding,
  onAdd,
  onRemove,
}: {
  value: string | null;
  adding: boolean;
  onAdd: (file: File) => Promise<string | null>;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const choose = () => input.current?.click();
  // A row on a phone; beside the name it fills its corner of the card.
  return (
    <div className="flex flex-col">
      <span className="field-label">Photo (optional)</span>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Photo of the dish"
        disabled={adding}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          // Cleared, so choosing the same photo again still counts.
          event.target.value = "";
          if (!file) return;
          setError(null);
          setError(await onAdd(file));
        }}
      />
      {value && !adding ? (
        <div className="flex flex-1 items-center overflow-hidden rounded border border-line bg-card sm:flex-col sm:items-stretch">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="" className="h-16 w-20 shrink-0 object-cover sm:h-[88px] sm:w-full" />
          <div className="flex flex-1 items-center justify-between gap-cp-2 px-cp-3 sm:pr-cp-1">
            <button
              type="button"
              className="min-h-[44px] whitespace-nowrap text-cp-body font-semibold underline"
              onClick={choose}
            >
              Change photo
            </button>
            <IconButton tone="danger" className="border-transparent" aria-label="Remove photo" onClick={onRemove}>
              <TrashIcon size={ICON_SIZE.md} />
            </IconButton>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="flex min-h-14 w-full flex-1 items-center justify-center gap-cp-2 rounded border border-dashed border-line-strong text-cp-body font-semibold"
          disabled={adding}
          onClick={choose}
        >
          {adding ? <SpinnerIcon size={ICON_SIZE.md} /> : <ImageIcon size={ICON_SIZE.md} />}
          {adding ? "Adding your photo…" : "Add a photo"}
        </button>
      )}
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The recipe's own memory or note, never the whole page's (Amelia, 2026-12-28). */
function MemoryField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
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
      />
    </div>
  );
}
