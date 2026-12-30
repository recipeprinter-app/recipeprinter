import { track, type EventProps } from "@/lib/analytics";
import { arrivalProps } from "@/lib/arrival";

/**
 * How every paywall counts itself: `paywallViewed`, never `track` directly
 * (lib/paywallSeen.test.ts checks), so each view carries its upgrade design.
 */

/**
 * Which upgrade design a dialog event came from, so a release can be read
 * against the ones before it (scripts/upgrade-release-report.mjs). Change it
 * whenever the dialogs' plans, prices, periods or free ways change how they're
 * offered. Not sent before "pro_first", the 2026-12-24 return to Pro first.
 */
export const UPGRADE_DESIGN = "pro_first";

/** An upgrade prompt is on screen. */
export function paywallViewed(props: Omit<EventProps["paywall_viewed"], "design" | "opensAs">): void {
  track("paywall_viewed", { ...props, ...arrivalProps(), design: UPGRADE_DESIGN });
}
