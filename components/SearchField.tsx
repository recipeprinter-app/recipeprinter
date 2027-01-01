"use client";

import type { ReactNode } from "react";
import { IconButton } from "@/components/Controls";
import { ICON_SIZE, SearchIcon, XIcon } from "@/components/icons";

/**
 * The app's one search box (Amelia, 2027-01-01): Projects, Recipes, the organizer
 * and every list of recipes to import use it, at one size. Its own clear button;
 * Escape clears.
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  id,
  className = "",
  trailing,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** For screen readers; the placeholder alone disappears once typed in. */
  label: string;
  id?: string;
  className?: string;
  /** A control that belongs to this search, after the clear button: the
      organizer's search options. */
  trailing?: ReactNode;
}) {
  return (
    <div className={`search-field ${className}`.trim()}>
      <SearchIcon size={ICON_SIZE.md} />
      <input
        id={id}
        type="search"
        className="search-field__input"
        placeholder={placeholder}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onChange("");
          }
        }}
      />
      {value && (
        <IconButton className="icon-button--bare" aria-label="Clear search" title="Clear search" onClick={() => onChange("")}>
          <XIcon size={ICON_SIZE.sm} />
        </IconButton>
      )}
      {trailing}
    </div>
  );
}
