"use client";

import { useRef, useState, type ReactNode } from "react";
import { AnchoredMenu } from "@/components/AnchoredMenu";
import { ChevronDownIcon, ICON_SIZE, SpinnerIcon } from "@/components/icons";

/**
 * One open button, split the way Print and Download are: the main half opens
 * the file, the arrow offers the other way in. Paprika's HTML export is a
 * folder, and a browser's file window can open files or folders but never
 * both, so the folder needs its own window; this keeps that one button
 * rather than two side by side (Amelia, 2026-12-08). Without `more` it's a
 * plain button.
 */
export function SplitOpenButton({
  label,
  ariaLabel,
  icon,
  onOpen,
  more,
  busy = false,
  compact = false,
}: {
  label: string;
  ariaLabel?: string;
  icon?: ReactNode;
  onOpen: () => void;
  more?: { label: string; onSelect: () => void };
  busy?: boolean;
  /** The small one, in a row of text. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const className = compact ? "btn btn-secondary btn-compact" : "btn btn-secondary";
  const main = (
    <button
      type="button"
      onClick={onOpen}
      disabled={busy}
      aria-busy={busy || undefined}
      aria-label={ariaLabel}
      className={className}
    >
      {busy ? <SpinnerIcon size={compact ? ICON_SIZE.sm : ICON_SIZE.md} /> : icon}
      {label}
    </button>
  );
  if (!more) return main;
  return (
    <span className="recipe-print-split">
      {main}
      <button
        ref={anchorRef}
        type="button"
        className={className}
        disabled={busy}
        aria-label="More ways to open"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronDownIcon size={compact ? ICON_SIZE.sm : ICON_SIZE.md} />
      </button>
      {open && (
        <AnchoredMenu anchorRef={anchorRef} onClose={() => setOpen(false)} label="Ways to open" align="end">
          <button
            type="button"
            role="menuitem"
            className="cp-menu__item"
            onClick={() => {
              setOpen(false);
              more.onSelect();
            }}
          >
            {more.label}
          </button>
        </AnchoredMenu>
      )}
    </span>
  );
}
