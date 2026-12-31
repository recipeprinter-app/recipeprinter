function formatMinutes(totalMinutes: number): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) return "";

  const rounded = Math.round(totalMinutes);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  const parts: string[] = [];

  if (hours > 0) parts.push(`${hours} hr`);
  if (minutes > 0) parts.push(`${minutes} min`);

  return parts.join(" ") || `${rounded} min`;
}

export function parseIsoDuration(
  value: string,
): { days: number; hours: number; minutes: number } | null {
  const match = value.match(/^P(?:(\d+(?:\.\d+)?)D)?T?(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?$/i);
  if (!match) return null;

  return {
    days: match[1] ? Number(match[1]) : 0,
    hours: match[2] ? Number(match[2]) : 0,
    minutes: match[3] ? Number(match[3]) : 0,
  };
}

function minutesFromRecipeTime(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const iso = parseIsoDuration(trimmed);
  if (iso) {
    const total = iso.days * 24 * 60 + iso.hours * 60 + iso.minutes;
    return total > 0 ? total : null;
  }

  const minuteOnly = trimmed.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)$/i);
  if (minuteOnly) return Number(minuteOnly[1]);

  const hours = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:hrs?|hours?|h)/i);
  const minutes = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:mins?|minutes?|m)/i);
  if (hours || minutes) {
    return (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0);
  }

  return null;
}

/**
 * A time somebody WROTE a qualifier into: a range, an open end, an
 * approximation, a fraction.
 *
 * These must survive to the page untouched. `minutesFromRecipeTime` searches
 * for the first number that has a unit after it, which on "12 to 24 hrs."
 * finds the 24 and answers 1440 — so a card that says a roast can be done in
 * twelve hours printed "24 hr", telling the cook to run a crock pot for a day.
 * Off a pre-printed recipe card ("Cooking time ____") a range is the norm, not
 * an edge case.
 *
 * Collapsing is only safe for a duration stated as ONE quantity. Anything the
 * cook qualified says something a single number cannot, so it is passed
 * through verbatim rather than approximated. A compound like "1 hour 30
 * minutes" is still one duration and still normalizes.
 */
const AUTHORED_QUALIFIER =
  /\d\s*(?:to|or)\b|\d\s*[-–—+/]|\b(?:at least|up to|or more|or so|about|around|roughly)\b|~/i;

/** Nothing but numbers with time units: "24 hrs.", "1 hour 30 minutes", "1 hr, 15 min". */
const ONLY_A_DURATION =
  /^(?:\s*\d+(?:\.\d+)?\s*(?:h|hrs?|hours?|m|mins?|minutes?)\.?\s*(?:,|and)?)+\s*$/i;

export function formatRecipeTime(value?: string | number | null): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === "number") {
    return formatMinutes(value) || null;
  }

  const trimmed = value.trim();
  if (!trimmed) return null;

  if (AUTHORED_QUALIFIER.test(trimmed)) return trimmed;
  // Tidied only when the text IS a duration ("45 minutes", "1 hour 30
  // minutes", "PT30M"). Anything more the cook wrote ("45 minutes to one
  // hour", "30 minutes plus chilling") is theirs and prints as written: the
  // parser below would keep the first number and drop the rest.
  if (!parseIsoDuration(trimmed) && !ONLY_A_DURATION.test(trimmed)) return trimmed;

  const minutes = minutesFromRecipeTime(trimmed);
  return minutes === null ? trimmed : formatMinutes(minutes) || trimmed;
}

type RecipeTimes = { prepTime?: string; cookTime?: string; totalTime?: string };

/** A time that says something: not blank, and not the "0 minutes" a page
    gives a step it doesn't have. */
function statedTime(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  const iso = parseIsoDuration(value.trim());
  if (iso ? iso.days + iso.hours + iso.minutes === 0 : /^0+\s*(?:h|hrs?|hours?|m|mins?|minutes?)?\.?$/i.test(value.trim())) {
    return undefined;
  }
  return value;
}

/** Prep and cook both given and no total to stand for them: they print
    together, since either alone leaves out what the recipe says. */
function printsPrepAndCook(recipe: RecipeTimes): boolean {
  return !recipe.totalTime && Boolean(statedTime(recipe.prepTime) && statedTime(recipe.cookTime));
}

/**
 * The one time a recipe prints, as stored: its total, or its prep and cook
 * together, or whichever of the two it has. Every place that shows, edits or
 * asks about a recipe's time reads it here.
 */
export function recipeTime(recipe: RecipeTimes): string | undefined {
  if (printsPrepAndCook(recipe)) {
    return `Prep ${formatRecipeTime(recipe.prepTime)}, cook ${formatRecipeTime(recipe.cookTime)}`;
  }
  return recipe.totalTime || statedTime(recipe.cookTime) || statedTime(recipe.prepTime) || recipe.cookTime || recipe.prepTime;
}

/** `recipeTime` typed over: still "Prep …, cook …" and it is still the two. */
export function prepAndCookTyped(value: string): { prepTime: string; cookTime: string } | null {
  const match = value.trim().match(/^prep\s+(.+?),\s*cook\s+(.+)$/i);
  return match ? { prepTime: match[1].trim(), cookTime: match[2].trim() } : null;
}

/** What the time is called when nobody has named it. */
export function recipeTimeLabel(recipe: RecipeTimes): string {
  if (printsPrepAndCook(recipe)) return "Time";
  const prepAlone = !recipe.totalTime && !statedTime(recipe.cookTime) && statedTime(recipe.prepTime);
  return prepAlone ? "Prep time" : "Cook time";
}
