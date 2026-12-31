"use client";

import { useCallback, useRef, useState } from "react";
import { AnchoredMenu } from "@/components/AnchoredMenu";
import { IconButton } from "@/components/Controls";
import { CheckIcon, ICON_SIZE, SortIcon } from "@/components/icons";
import { useBookKindWords } from "@/lib/bookKind";
import type { RailSortMode } from "@/types/recipe";

const SORT_OPTIONS: Array<{ value: RailSortMode; label: string }> = [
  { value: "custom", label: "Custom order" },
  { value: "title", label: "A–Z by title" },
];

/**
 * The organizer's sort button and its menu, on the desktop organizer and a
 * phone's. Its own button beside the filter's (Amelia, 2026-12-04): one
 * reorders the book, the other only hides recipes from view, and sharing a
 * button hid which of the two was on.
 */
export function OrganizeSortMenu({ mode, onSort, align = "start" }: {
  mode: RailSortMode;
  onSort: (mode: RailSortMode) => void;
  align?: "start" | "end";
}) {
  const { say } = useBookKindWords();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  return (
    <div className="recipe-organize-bar__sort" ref={anchorRef}>
      <IconButton
        aria-label={mode !== "custom" ? "Sort recipes, sorted A to Z" : "Sort recipes"}
        title="Sort"
        aria-haspopup="menu"
        aria-expanded={open}
        selected={open || mode !== "custom"}
        onClick={() => setOpen((value) => !value)}
      >
        <SortIcon size={ICON_SIZE.md} />
      </IconButton>
      {open && (
        <AnchoredMenu
          anchorRef={anchorRef}
          onClose={close}
          label="Sort recipes"
          align={align}
          className="recipe-organize-bar__sort-menu"
        >
          {/* Sort reorders the book itself, so "Custom order" restores the
              order A-Z replaced. The note answers the fear it raises: "will
              this shuffle my chapters?" */}
          <p className="cp-menu__heading">Sort</p>
          {SORT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={mode === option.value}
              className={`cp-menu__item ${mode === option.value ? "is-active" : ""}`}
              onClick={() => onSort(option.value)}
            >
              <span className="recipe-organize-bar__sort-check">
                {mode === option.value && <CheckIcon size={ICON_SIZE.sm} />}
              </span>
              {option.label}
            </button>
          ))}
          <p className="recipe-organize-bar__sort-note">
            {say("Within each chapter. Your chapters stay in the order you put them.")}
          </p>
        </AnchoredMenu>
      )}
    </div>
  );
}
