import { appEnvironment } from "@/lib/buildEnvironment";

/**
 * Whether Collect recipes shows (lib/book/collection.ts): in development and
 * on staging, and in production once Amelia turns it on, after CookPilot's
 * `recipePrinterCollection` and the rules are deployed there. Off, nothing
 * shows in a book, `/c` is not found, and no page or paywall lists it (the
 * copy goes through `whenCollecting`). Not a client module, so the `/c`
 * route's server code can ask too.
 */
const LIVE_IN_PRODUCTION = false;

export function collectRecipesLive(): boolean {
  return appEnvironment() !== "production" || LIVE_IN_PRODUCTION;
}

/** Copy that mentions collecting, and what it says until collecting is live. */
export function whenCollecting(live: string, before = ""): string {
  return collectRecipesLive() ? live : before;
}
