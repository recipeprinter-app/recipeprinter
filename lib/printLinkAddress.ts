/** What a print hand-off link (lib/printHandoff) puts between its address and the deck it carries. */
export const PRINT_DECK_FRAGMENT = "#rp=";

/** Our print page's address, then the deck. Only ours: a recipe site may use any `#` it likes. */
const PRINT_LINK_DECK = /(\/print(?:\?[^#\s"'<>]*)?)#rp=[^\s"'<>]*/g;

/**
 * The same value with the deck taken out of every print hand-off link in it.
 * Nothing else changes: other `#` parts, recipe addresses and `handoff=1`,
 * which still says how the tab was opened, all stay.
 *
 * Whatever holds no such link comes back as the same object, so a recording's
 * page contents pass through untouched and uncopied.
 */
export function withoutPrintDeck<T>(value: T): T {
  return strip(value) as T;
}

function strip(value: unknown): unknown {
  if (typeof value === "string") {
    return value.includes(PRINT_DECK_FRAGMENT) ? value.replace(PRINT_LINK_DECK, "$1") : value;
  }
  if (Array.isArray(value)) {
    const stripped = value.map(strip);
    return stripped.some((entry, index) => entry !== value[index]) ? stripped : value;
  }
  if (!isPlainObject(value)) return value;
  let changed: Record<string, unknown> | null = null;
  for (const [key, entry] of Object.entries(value)) {
    const stripped = strip(entry);
    if (stripped === entry) continue;
    changed ??= { ...value };
    changed[key] = stripped;
  }
  return changed ?? value;
}

/** Dates and the like go through as they are. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === "[object Object]";
}
