import type { CaptureResult, SessionRecordingOptions } from "posthog-js";

/**
 * Keeping recipe collections (`/c/{token}`, lib/book/collection.ts) private in
 * PostHog. The token is the link's whole secret, and whoever opens the link
 * came to send a friend a recipe, not to use RecipePrinter. So:
 *
 * - no event or recording carries the token, from any page: the contributor's
 *   address, an organizer's share buttons, the page someone came from;
 * - a recording of a contributor's page shows where they press and get stuck,
 *   with every word hidden and every picture blank;
 * - in the organizer's own view of what was sent, a contributor's name, their
 *   note and their photos are hidden (`CONTRIBUTED`), and nothing else is: the
 *   recipe, the buttons and what the organizer does with them stay in the
 *   recording (Amelia, 2026-12-31).
 *
 * The organizer's emails carry a second secret, in the link that turns them
 * off (`/collection-emails#{token}`), and the same goes for it.
 *
 * The ad tags never load there at all (lib/adTags.ts), and the page tells no
 * other page its address (its Referrer-Policy, next.config.mjs).
 */

/** `/c/{token}`, plain or as it's encoded inside a share link. The token is
    always 22 characters, so a site's own `/c/` addresses (an old YouTube
    channel) stay as they are. */
const TOKEN_IN_TEXT = /(\/|%2F)c(\/|%2F)[A-Za-z0-9_-]{22}(?![A-Za-z0-9_-])/gi;
const EMAILS_OFF_TOKEN = /(\/collection-emails[^#\s]*#)[A-Za-z0-9_-]+/gi;

/** A waiting photo's address, whose download token is all it takes to open it. */
const SUBMITTED_PHOTO = /(recipeprinter(?:%2F|\/)collections(?:%2F|\/)).*$/i;

export function withoutCollectionToken(text: string): string {
  // A picture written out as text holds no addresses.
  if (text.startsWith("data:")) return text;
  return text.replace(TOKEN_IN_TEXT, "$1c$2link").replace(EMAILS_OFF_TOKEN, "$1link");
}

export function isCollectionPage(pathname: string): boolean {
  return pathname.startsWith("/c/");
}

/** Every string in an event, however deep (a crash's stack frames name the page). */
function scrub<T>(value: T): T {
  if (typeof value === "string") return withoutCollectionToken(value) as T;
  if (Array.isArray(value)) return value.map(scrub) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, scrub(inner)])) as T;
  }
  return value;
}

/** PostHog's `before_send`. Recordings are cleaned as they're made, below. */
export function keepCollectionsPrivate(event: CaptureResult | null): CaptureResult | null {
  if (!event || event.event === "$snapshot") return event;
  const clean = scrub(event);
  // The tab's title is the cookbook's name.
  if (isCollectionPage(window.location.pathname)) delete clean.properties.title;
  return clean;
}

/** On an element holding only what a contributor said about themselves: its
    text, and the addresses it links to, stay out of recordings. */
export const CONTRIBUTED = { "data-contributed": "" } as const;
/** On a contributor's photo: a blank of the same size in recordings. PostHog
    records no press on one, so it also takes `pointer-events-none`, and the
    button or link around it gets the press. */
export const CONTRIBUTED_PHOTO = { "data-contributed-photo": "" } as const;

/** Attributes that say something in words. */
const WORDED = new Set(["alt", "aria-description", "aria-label", "content", "placeholder", "title"]);

/** Masking for a recording that starts on this page. */
export function recordingPrivacy(pathname: string): SessionRecordingOptions {
  const contributor = isCollectionPage(pathname);
  return {
    maskAllInputs: true,
    maskCapturedNetworkRequestFn: (request) => ({ ...request, name: withoutCollectionToken(request.name).replace(SUBMITTED_PHOTO, "$1photo") }),
    maskAttributeFn: (name, value, element) =>
      (contributor && WORDED.has(name)) || (name === "href" && element?.hasAttribute("data-contributed"))
        ? "***"
        : withoutCollectionToken(value),
    ...(contributor
      ? {
          maskTextSelector: "*",
          // Pictures, and the tags in <head> that name or preload them.
          blockSelector: 'img, picture, video, canvas, link[as="image"]',
        }
      : { maskTextSelector: "[data-contributed]", blockSelector: "[data-contributed-photo]" }),
  };
}
