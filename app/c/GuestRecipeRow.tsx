"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconButton } from "@/components/Controls";
import {
  ChevronRightIcon,
  ICON_SIZE,
  ImageIcon,
  MessageIcon,
  PencilIcon,
  SpinnerIcon,
  TrashIcon,
} from "@/components/icons";
import { PhotoField } from "@/components/PhotoField";
import { linesOf, recipeFacts } from "@/lib/book/collection";
import { pickedPhoto } from "@/lib/collectionRead";
import { FULL_PHOTO } from "@/lib/coverPhoto";
import type { GuestRecipe } from "@/lib/book/guestRecipes";

/**
 * One on the list to send (Amelia, 2026-12-28): open, it shows everything we
 * gathered, with a photo and a memory to add; closed, just its name. The only
 * one is always open.
 */
export function GuestRecipeRow({
  recipe,
  open,
  onToggle,
  onEdit,
  onRemove,
  onChange,
  disabled,
}: {
  recipe: GuestRecipe;
  open: boolean;
  /** Absent when it is the only one. */
  onToggle?: () => void;
  onEdit: () => void;
  onRemove: () => void;
  onChange: (changes: Partial<GuestRecipe>) => void;
  disabled: boolean;
}) {
  const reading = recipe.status === "reading";
  const title = recipe.form.title.trim() || "Your recipe";
  const facts = recipeFacts(recipe.form.time.trim(), recipe.form.servings);
  const name = (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className={`font-bold ${open ? "break-words" : "truncate"}`}>{title}</span>
      {open && facts ? <span className="text-cp-small text-ink-soft">{facts}</span> : null}
    </span>
  );
  return (
    <li className={open ? "rounded-lg bg-[color-mix(in_srgb,var(--cp-ink)_4%,var(--cp-card))] px-cp-4 py-cp-3" : ""}>
      <div className="flex min-h-[44px] items-center gap-cp-2">
        {reading ? (
          <p className="flex min-w-0 flex-1 items-center gap-cp-2 text-ink-soft" role="status">
            <SpinnerIcon size={ICON_SIZE.md} /> Reading {recipe.label}…
          </p>
        ) : onToggle ? (
          <button
            type="button"
            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-cp-2 text-left"
            aria-expanded={open}
            onClick={onToggle}
          >
            <span className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`}>
              <ChevronRightIcon size={ICON_SIZE.md} />
            </span>
            {name}
          </button>
        ) : (
          <p className="flex min-w-0 flex-1">{name}</p>
        )}
        {reading ? null : (
          <IconButton aria-label={`Edit ${title}`} disabled={disabled} onClick={onEdit}>
            <PencilIcon size={ICON_SIZE.md} />
          </IconButton>
        )}
        <IconButton
          tone="danger"
          aria-label={reading ? "Remove" : `Remove ${title}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <TrashIcon size={ICON_SIZE.md} />
        </IconButton>
      </div>
      {open && !reading ? (
        <div className="flex flex-col gap-cp-4 pt-cp-3 text-cp-body">
          {recipe.notice ? (
            <div>
              <p>{recipe.notice}</p>
              <button type="button" className="btn btn-secondary mt-cp-2" disabled={disabled} onClick={onEdit}>
                Type it in
              </button>
            </div>
          ) : null}
          {recipe.photosLost ? (
            <p role="status">The page reloaded and we couldn&apos;t keep every photo. Add yours again if it&apos;s missing.</p>
          ) : null}
          <Lines heading="Ingredients" lines={linesOf(recipe.form.ingredients)} />
          <Lines heading="Steps" lines={linesOf(recipe.form.steps)} numbered />
          <Lines heading="Notes" lines={linesOf(recipe.form.notes)} />
          <div className="flex flex-col">
            <PhotoField
              name="Recipe photo"
              value={{ url: recipe.dishPhoto, crop: recipe.dishCrop ?? FULL_PHOTO }}
              onChange={({ url, crop }) => onChange({ dishPhoto: url, dishCrop: crop, photosLost: undefined })}
              store={pickedPhoto}
              disabled={disabled}
              empty={(choose) => (
                <AddLink icon={<ImageIcon size={ICON_SIZE.md} />} disabled={disabled} onClick={choose}>
                  Add photo
                </AddLink>
              )}
            />
            <Memory value={recipe.note} disabled={disabled} onChange={(note) => onChange({ note })} />
          </div>
        </div>
      ) : null}
    </li>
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

/** Something more they can add, as a link in the recipe. */
function AddLink({ icon, disabled, onClick, children }: { icon: ReactNode; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="inline-flex min-h-[44px] items-center gap-cp-2 self-start font-semibold text-brand-ink hover:underline"
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  );
}

/** The recipe's own memory or note, never the whole page's. Left empty, it
    goes back to being the link that asks for one. */
function Memory({ value, disabled, onChange }: { value: string; disabled: boolean; onChange: (value: string) => void }) {
  const [writing, setWriting] = useState(false);
  if (!value && !writing) {
    return (
      <AddLink icon={<MessageIcon size={ICON_SIZE.md} />} disabled={disabled} onClick={() => setWriting(true)}>
        Add a memory or note
      </AddLink>
    );
  }
  return (
    <MemoryField
      value={value}
      disabled={disabled}
      focus={writing}
      onChange={onChange}
      onFocus={() => setWriting(true)}
      onLeave={(left) => {
        if (!left.trim()) onChange("");
        setWriting(false);
      }}
    />
  );
}

function MemoryField({
  value,
  disabled,
  focus,
  onChange,
  onFocus,
  onLeave,
}: {
  value: string;
  disabled: boolean;
  /** Just asked for, so they can start typing. */
  focus: boolean;
  onChange: (value: string) => void;
  onFocus: () => void;
  /** They clicked or tabbed away, leaving this in it. */
  onLeave: (value: string) => void;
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
    <div className="py-cp-2">
      <label className="field-label" htmlFor={id}>
        A memory or note
      </label>
      <textarea
        id={id}
        ref={field}
        className="field block !min-h-0 !resize-none overflow-hidden bg-card"
        rows={1}
        autoFocus={focus}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        onBlur={(event) => {
          const box = event.target;
          const leave = () => {
            if (document.activeElement !== box) onLeave(box.value);
          };
          // Left by pressing something: closing now would move that button out
          // from under the press, and it would do nothing.
          if (document.querySelector(":active")) window.addEventListener("pointerup", () => window.setTimeout(leave), { once: true });
          else leave();
        }}
        maxLength={1000}
        placeholder="Tell us why this recipe is special"
      />
    </div>
  );
}
