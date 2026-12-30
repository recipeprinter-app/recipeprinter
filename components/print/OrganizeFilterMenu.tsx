"use client";

import { useCallback, useRef, useState } from "react";
import { AnchoredMenu } from "@/components/AnchoredMenu";
import { IconButton } from "@/components/Controls";
import { CheckIcon, FilterIcon, ICON_SIZE } from "@/components/icons";
import { ORGANIZE_FILTER_OPTIONS, type OrganizeFilter } from "@/lib/organizeFilter";
import type { BookCategory } from "@/lib/recipeCategories";

/**
 * The organizer's filter button and its menu, on the desktop organizer and in
 * a phone's Pages view. Every row can be on at once, so the menu stays open on
 * a press. The badge counts what is on, so a narrowed organizer never passes
 * for the whole book.
 *
 * Categories are listed only when the book's recipes have some: a book typed in
 * by hand has no use for an empty heading.
 */
export function OrganizeFilterMenu({
  readiness,
  categories,
  chosenCategories,
  onCategories,
  align = "start",
}: {
  /** "Show recipes" with no photo, no steps... Left out on a phone, whose
      organizer has never offered them. */
  readiness?: {
    chosen: readonly OrganizeFilter[];
    onChange: (filters: OrganizeFilter[]) => void;
    count: (filter: OrganizeFilter) => number;
  };
  categories: readonly BookCategory[];
  chosenCategories: readonly string[];
  onCategories: (keys: string[]) => void;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const on = (readiness?.chosen.length ?? 0) + chosenCategories.length;
  const clear = on > 0 && (
    <button
      type="button"
      className="recipe-organize-bar__filter-clear"
      onClick={() => {
        readiness?.onChange([]);
        onCategories([]);
      }}
    >
      Clear
    </button>
  );
  const row = (key: string, label: string, count: number, checked: boolean, onToggle: () => void) => (
    <button
      key={key}
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      className={`cp-menu__item ${checked ? "is-active" : ""}`}
      onClick={onToggle}
    >
      <span className="recipe-organize-bar__sort-check">{checked && <CheckIcon size={ICON_SIZE.sm} />}</span>
      <span className="recipe-organize-bar__filter-label">{label}</span>
      <span className="recipe-organize-bar__filter-count">{count}</span>
    </button>
  );

  return (
    <div className="recipe-organize-bar__sort" ref={anchorRef}>
      <IconButton
        aria-label={on > 0 ? `Filter recipes, ${on} filter${on === 1 ? "" : "s"} applied` : "Filter recipes"}
        title="Filter"
        aria-haspopup="menu"
        aria-expanded={open}
        selected={open || on > 0}
        onClick={() => setOpen((value) => !value)}
      >
        <FilterIcon size={ICON_SIZE.md} />
      </IconButton>
      {on > 0 && (
        <span className="recipe-organize-bar__filter-badge" aria-hidden>
          {on}
        </span>
      )}
      {open && (
        <AnchoredMenu
          anchorRef={anchorRef}
          onClose={close}
          label="Filter recipes"
          align={align}
          className="recipe-organize-bar__sort-menu recipe-organize-bar__filter-menu"
        >
          {readiness && (
            <>
              <div className="recipe-organize-bar__menu-head">
                <p className="cp-menu__heading">Show recipes</p>
                {clear}
              </div>
              {ORGANIZE_FILTER_OPTIONS.map(({ value, label }) => {
                const checked = readiness.chosen.includes(value);
                return row(value, label, readiness.count(value), checked, () =>
                  readiness.onChange(toggled(readiness.chosen, value)),
                );
              })}
            </>
          )}
          {categories.length > 0 && (
            <>
              <div className={readiness ? "recipe-organize-bar__menu-group" : "recipe-organize-bar__menu-head"}>
                <p className="cp-menu__heading">Category</p>
                {!readiness && clear}
              </div>
              {categories.map(({ key, name, count }) =>
                row(`category-${key}`, name, count, chosenCategories.includes(key), () =>
                  onCategories(toggled(chosenCategories, key)),
                ),
              )}
            </>
          )}
        </AnchoredMenu>
      )}
    </div>
  );
}

function toggled<T>(list: readonly T[], entry: T): T[] {
  return list.includes(entry) ? list.filter((each) => each !== entry) : [...list, entry];
}
