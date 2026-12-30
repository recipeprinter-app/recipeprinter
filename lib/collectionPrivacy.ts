import type { CaptureResult, SessionRecordingOptions } from "posthog-js";

/**
 * Keeping recipe collections (`/c/{token}`, lib/book/collection.ts) private in
 * PostHog. The token is the link's whole secret, and whoever opens the link
 * came to send a friend a recipe, not to use RecipePrinter. So:
 *
 * - no event or recording carries the token, from any page: the contributor's
 *   address, an organizer's share buttons, the page someone came from;
 * - a recording of a contributor's page shows where they press and get stuck,
 *   with every word hidden and every picture blank.
 *
 * The ad tags never load there at all (lib/adTags.ts), and the page tells no
 * other page its address (its Referrer-Policy, next.config.mjs).
 */

/** `/c/{token}`, plain or as it's encoded inside a share link. The token is
    always 22 characters, so a site's own `/c/` addresses (an old YouTube
    channel) stay as they are. */
const TOKEN_IN_TEXT = /(\/|%2F)c(\/|%2F)[A-Za-z0-9_-]{22}(?![A-Za-z0-9_-])/gi;

export function withoutCollectionToken(text: string): string {
  // A picture written out as text holds no addresses.
  if (text.startsWith("data:")) return text;
  return text.replace(TOKEN_IN_TEXT, "$1c$2link");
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

/** Attributes that say something in words. */
const WORDED = new Set(["alt", "aria-description", "aria-label", "content", "placeholder", "title"]);

/** Masking for a recording that starts on this page. */
export function recordingPrivacy(pathname: string): SessionRecordingOptions {
  const contributor = isCollectionPage(pathname);
  return {
    maskAllInputs: true,
    maskCapturedNetworkRequestFn: (request) => ({ ...request, name: withoutCollectionToken(request.name) }),
    maskAttributeFn: (name, value) =>
      contributor && WORDED.has(name) ? "***" : withoutCollectionToken(value),
    ...(contributor
      ? {
          maskTextSelector: "*",
          // Pictures, and the tags in <head> that name or preload them.
          blockSelector: 'img, picture, video, canvas, link[as="image"]',
        }
      : {}),
  };
}
