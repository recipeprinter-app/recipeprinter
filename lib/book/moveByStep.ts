/**
 * Moving recipes one place earlier or later inside their own chapter, without
 * dragging (the keyboard, and the tile menu's Move earlier and Move later).
 */

/** Where the moved recipes land: `index` counts the chapter without them, as `moveItemsInMeta` does. */
export interface StepMove {
  index: number;
  /** The first moved recipe's place among the chapter's recipes, from 1. */
  place: number;
  of: number;
}

/**
 * `order` is the chapter's recipes; `moving` the ones to move, kept together
 * in their own order. `shown` limits what counts as a place to the recipes on
 * screen, so with a search on, one press always visibly moves. Null at the end
 * it is moving toward.
 */
export function moveByStep(
  order: readonly string[],
  moving: ReadonlySet<string>,
  step: -1 | 1,
  shown?: ReadonlySet<string>,
): StepMove | null {
  const at = order.flatMap((id, index) => (moving.has(id) ? [index] : []));
  if (at.length === 0) return null;
  const isPlace = (id: string) => !moving.has(id) && (!shown || shown.has(id));
  const rest = order.filter((id) => !moving.has(id));
  const neighbour =
    step === -1
      ? order.slice(0, at[0]).reverse().find(isPlace)
      : order.slice(at[at.length - 1]! + 1).find(isPlace);
  if (neighbour === undefined) return null;
  const index = rest.indexOf(neighbour) + (step === 1 ? 1 : 0);
  return { index, place: index + 1, of: order.length };
}
