"use client";

import { createPortal } from "react-dom";
import { SelectionBar } from "@/components/SelectionBar";
import { ChevronDownIcon, ICON_SIZE, TrashIcon } from "@/components/icons";

/**
 * The organizer's selection bar (components/SelectionBar): "Select all" takes
 * everything it is showing, so with a category on, that category's recipes and
 * no others. A selection can outlast the filter it was made under, which is how
 * recipes from two categories are gathered, so any out of sight are counted.
 *
 * On the body: the organizer's toolbar is sticky, and the bar floats over the
 * whole screen.
 */
export function OrganizeSelectionBar({
  shownIds,
  selected,
  onSelectShown,
  onMove,
  onDelete,
  onClose,
}: {
  /** The recipes the organizer is showing, in book order. */
  shownIds: readonly string[];
  selected: ReadonlySet<string>;
  onSelectShown: (select: boolean) => void;
  /** Opens "Move to" above the button. */
  onMove: (at: { x: number; y: number; above: number }) => void;
  /** Asks, as every delete does. */
  onDelete: () => void;
  onClose: () => void;
}) {
  const shownSelected = shownIds.filter((id) => selected.has(id)).length;
  const all = shownIds.length > 0 && shownSelected === shownIds.length;
  return createPortal(
    <SelectionBar
      count={selected.size}
      hidden={selected.size - shownSelected}
      allSelected={all}
      canSelectAll={shownIds.length > 0}
      takeFocus
      onToggleAll={() => onSelectShown(!all)}
      onClose={onClose}
    >
      <button type="button" className="btn btn-secondary btn-compact" disabled={selected.size === 0} onClick={onDelete}>
        <TrashIcon size={ICON_SIZE.sm} />
        Delete
      </button>
      <button
        type="button"
        className="btn btn-primary btn-compact selection-bar__main"
        aria-haspopup="menu"
        disabled={selected.size === 0}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          onMove({ x: box.left, y: box.top, above: box.top - 8 });
        }}
      >
        Move to
        <ChevronDownIcon size={ICON_SIZE.sm} />
      </button>
    </SelectionBar>,
    document.body,
  );
}
