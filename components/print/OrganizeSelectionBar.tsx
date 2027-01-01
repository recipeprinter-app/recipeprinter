"use client";

import { TableCheckbox } from "@/components/TableCheckbox";
import { selectionCount } from "@/lib/importSelection";
import { ChevronDownIcon, ICON_SIZE, TrashIcon } from "@/components/icons";

/**
 * The organizer's selection line: select everything it is showing, then move
 * it. "Showing" is the point: with a category on, one press selects that
 * category's recipes and no others.
 *
 * Always there, so the list below never jumps as recipes are selected. A
 * selection can outlast the filter it was made under, which is how recipes from
 * two categories are gathered, so any that are out of sight are counted.
 */
export function OrganizeSelectionBar({
  shownIds,
  selected,
  onSelectShown,
  onMove,
  onDelete,
  onClear,
}: {
  /** The recipes the organizer is showing, in book order. */
  shownIds: readonly string[];
  selected: ReadonlySet<string>;
  onSelectShown: (select: boolean) => void;
  /** Opens "Move to" at the button's lower left corner. */
  onMove: (at: { x: number; y: number }) => void;
  /** Asks, as every delete does. */
  onDelete: () => void;
  onClear: () => void;
}) {
  const shownSelected = shownIds.filter((id) => selected.has(id)).length;
  const all = shownIds.length > 0 && shownSelected === shownIds.length;
  return (
    <div className="recipe-organize-bar__selection">
      {shownIds.length > 0 && (
        <label className="recipe-organize-bar__select-all">
          <TableCheckbox
            checked={all}
            indeterminate={shownSelected > 0 && !all}
            onChange={() => onSelectShown(!all)}
            label={all ? "Deselect all" : `Select all ${shownIds.length} recipes shown`}
          />
          {selected.size === 0 && <span aria-hidden>Select all {shownIds.length}</span>}
        </label>
      )}
      <span role="status">{selectionCount(selected.size, selected.size - shownSelected)}</span>
      {selected.size > 0 && (
        <>
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            aria-haspopup="menu"
            onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              onMove({ x: box.left, y: box.bottom + 4 });
            }}
          >
            Move to
            <ChevronDownIcon size={ICON_SIZE.sm} />
          </button>
          <button type="button" className="btn btn-secondary btn-compact" onClick={onDelete}>
            <TrashIcon size={ICON_SIZE.sm} />
            Delete
          </button>
          <button type="button" className="btn-ghost btn-compact" onClick={onClear}>
            Clear
          </button>
        </>
      )}
    </div>
  );
}
