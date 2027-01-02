"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/Controls";
import { ICON_SIZE, XIcon } from "@/components/icons";
import { selectionCount } from "@/lib/importSelection";

/** The button that had focus goes as the mode changes, so its counterpart takes
    it, without moving the page. Not when the page itself opened the mode. */
function useTakeFocus(take: boolean) {
  const ref = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (take) ref.current?.focus({ preventScroll: true });
    // Only as it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}

/** "Select", over a list whose items can be ticked. Gone while the bar is up. */
export function SelectButton({ takeFocus = false, onSelect }: { takeFocus?: boolean; onSelect: () => void }) {
  return (
    <button ref={useTakeFocus(takeFocus)} type="button" className="btn-ghost btn-compact" onClick={onSelect}>
      Select
    </button>
  );
}

/**
 * The bar over the foot of the screen while a list's items are being ticked
 * (Amelia, 2027-01-01): there from the press on Select, at "0 selected", with
 * Select all, what can be done with them, and an X at its end to stop.
 * For any list on a page; Organize in /print has its own, inside its panel.
 */
export function SelectionBar({
  count,
  hidden = 0,
  allSelected,
  canSelectAll = true,
  takeFocus = false,
  note,
  children,
  onToggleAll,
  onClose,
}: {
  count: number;
  /** How many of them a search is hiding. */
  hidden?: number;
  /** Everything listed is ticked. */
  allSelected: boolean;
  /** Something is listed to tick. */
  canSelectAll?: boolean;
  takeFocus?: boolean;
  /** A line under the rest. */
  note?: ReactNode;
  /** The actions, each `disabled` while `count` is 0. */
  children: ReactNode;
  onToggleAll: () => void;
  onClose: () => void;
}) {
  return (
    <div role="group" aria-label="Selection" className="selection-bar">
      <p role="status" className="selection-bar__count">{selectionCount(count, hidden) || "0 selected"}</p>
      <button
        ref={useTakeFocus(takeFocus)}
        type="button"
        className="btn-ghost btn-compact flex-none"
        disabled={!canSelectAll}
        onClick={onToggleAll}
      >
        {allSelected ? "Deselect all" : "Select all"}
      </button>
      <div className="selection-bar__actions">{children}</div>
      <IconButton className="icon-button--bare selection-bar__close" aria-label="Stop selecting" onClick={onClose}>
        <XIcon size={ICON_SIZE.md} />
      </IconButton>
      {note && <p className="selection-bar__note">{note}</p>}
    </div>
  );
}
