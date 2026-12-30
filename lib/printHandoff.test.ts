// @vitest-environment jsdom
import { resetDraftSavedAtForTest, takeDraftSavedAt, WORKING_DRAFT_KEY } from "@/lib/workingDraft";
import { afterEach, describe, expect, test } from "vitest";
import type { PostHog } from "posthog-js";
import { carriedAnalyticsBootstrap, setAnalyticsClientForTest } from "./analytics";
import { ANONYMOUS_OWNER_COOKIE, ANONYMOUS_OWNER_STORAGE_KEY, anonymousOwnerId } from "./anonymousOwner";
import { rememberedImportUsage, resetImportUsageForTest } from "./importMeter";
import { packPrintHandoff, printHandoffUrl, seedPrintHandoff } from "./printHandoff";
import type { ProjectMeta } from "./project";
import type { QueueItem } from "@/types/recipe";

/**
 * A cook in the Google app who presses Print is sent to a new Safari tab
 * (lib/printHandoff). Safari has none of the app's storage, so PostHog used to
 * start a brand-new anonymous person there: one cook showed up as one person
 * per Print press, and every print landed on someone who never imported
 * anything. The hand-off has to carry who they are.
 */
function stubClient(props: Record<string, unknown>, sessionId: string, optedOut = false) {
  return {
    get_property: (name: string) => props[name],
    get_distinct_id: () => props.distinct_id,
    get_session_id: () => sessionId,
    has_opted_out_capturing: () => optedOut,
  } as unknown as PostHog;
}

/** Opens the link the way Safari would: a fresh tab with empty storage. */
function arriveInSafari(link: string): void {
  const url = new URL(link.replace(/^x-safari-https:/, "https:"));
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.localStorage.setItem(WORKING_DRAFT_KEY, '{"v":2,"savedAt":1,"queue":[],"meta":null,"base":null}');
  resetDraftSavedAtForTest();
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  setAnalyticsClientForTest(null);
  expect(seedPrintHandoff()).toBe(true);
  // A deck just sent here isn't work left on an earlier day.
  expect(takeDraftSavedAt()).toBeNull();
}

const items = [{ id: "r1" }] as unknown as QueueItem[];
const meta = {} as ProjectMeta;

afterEach(() => setAnalyticsClientForTest(null));

describe("print hand-off keeps the PostHog visitor", () => {
  test("Safari continues the sender's person and session, once", () => {
    const senders = [
      // Signed out: the anonymous id is the person.
      { props: { distinct_id: "anon-1", $device_id: "anon-1", $user_state: "anonymous" }, expected: "anon-1" },
      // Signed in: carry the device id, which identify() already linked to the
      // account. Safari is signed out, so carrying the uid itself as identified
      // would be reset straight away (syncAnalyticsIdentity(null)).
      { props: { distinct_id: "uid-a", $device_id: "device-2", $user_state: "identified" }, expected: "device-2" },
    ];
    for (const { props, expected } of senders) {
      setAnalyticsClientForTest(stubClient(props, "session-1"));
      arriveInSafari(printHandoffUrl(packPrintHandoff(items, meta, new Map()), "https://recipeprinter.com"));
      expect(carriedAnalyticsBootstrap()).toEqual({ distinctID: expected, sessionID: "session-1" });
      // Read once: a later reload in Safari, maybe signed in by then, must not
      // be forced back to the carried anonymous id.
      expect(carriedAnalyticsBootstrap()).toBeUndefined();
    }

    // Someone who opted out of analytics sends nothing.
    setAnalyticsClientForTest(stubClient({ distinct_id: "anon-3", $device_id: "anon-3" }, "session-3", true));
    arriveInSafari(printHandoffUrl(packPrintHandoff(items, meta, new Map()), "https://recipeprinter.com"));
    expect(carriedAnalyticsBootstrap()).toBeUndefined();
  });
});

/**
 * The free imports are counted by browser id, and Safari has its own. On
 * 2026-12-15 an iPad pressed Print in the Google app, carried on importing in
 * the Safari tab it opened, and went back and forth: 10 counted in the app, 8
 * more in Safari. The hand-off has to carry the count along with the deck.
 */
describe("print hand-off keeps the free import count", () => {
  const APP_ID = "google-app-browser-0001";
  const SAFARI_ID = "safari-browser-000000001";
  const soon = Date.now() + 86_400_000;
  const usage = (used: number, nextFreeAt = soon) => ({ used, limit: 10, nextFreeAt, enforcing: true });

  /** One browser's storage: its id and the count it last heard. */
  function browser(id: string | null, count: ReturnType<typeof usage> | null): void {
    window.localStorage.clear();
    document.cookie = `${ANONYMOUS_OWNER_COOKIE}=; Max-Age=0; path=/`;
    if (id) {
      window.localStorage.setItem(ANONYMOUS_OWNER_STORAGE_KEY, id);
      document.cookie = `${ANONYMOUS_OWNER_COOKIE}=${id}; path=/`;
    }
    if (count) window.localStorage.setItem("recipeprinter:import-usage:v1", JSON.stringify(count));
    resetImportUsageForTest();
  }

  function handOff(safari: { id: string | null; count: ReturnType<typeof usage> | null }, appCount = usage(3)) {
    browser(APP_ID, appCount);
    const url = new URL(
      printHandoffUrl(packPrintHandoff(items, meta, new Map()), "https://recipeprinter.com").replace(/^x-safari-https:/, "https:"),
    );
    browser(safari.id, safari.count);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    expect(seedPrintHandoff()).toBe(true);
  }

  test("Safari goes on with one count, and never swaps a higher one for a lower one", () => {
    const cases = [
      { name: "Safari is new here", safari: { id: null, count: null }, id: APP_ID, used: 3 },
      { name: "Safari has an id but no imports", safari: { id: SAFARI_ID, count: null }, id: APP_ID, used: 3 },
      { name: "Safari has used fewer", safari: { id: SAFARI_ID, count: usage(1) }, id: APP_ID, used: 3 },
      { name: "Safari has used as many", safari: { id: SAFARI_ID, count: usage(3) }, id: APP_ID, used: 3 },
      { name: "Safari has used more", safari: { id: SAFARI_ID, count: usage(7) }, id: SAFARI_ID, used: 7 },
      { name: "Safari's higher count has reset", safari: { id: SAFARI_ID, count: usage(9, 1) }, id: APP_ID, used: 3 },
      { name: "already the same browser, further on", safari: { id: APP_ID, count: usage(6) }, id: APP_ID, used: 6 },
    ];
    for (const { name, safari, id, used } of cases) {
      handOff(safari);
      expect(anonymousOwnerId(), name).toBe(id);
      expect(document.cookie, name).toContain(`${ANONYMOUS_OWNER_COOKIE}=${id}`);
      expect(rememberedImportUsage()?.used, name).toBe(used);
    }
  });

  test("a link with no count, or a mangled one, leaves Safari's own", () => {
    for (const imports of [undefined, { id: "bad id;" }, { id: 5 }, { id: APP_ID, usage: { used: "x" } }, null]) {
      browser(SAFARI_ID, usage(2));
      const handoff = { ...packPrintHandoff(items, meta, new Map()), imports } as unknown as Parameters<typeof printHandoffUrl>[0];
      const url = new URL(printHandoffUrl(handoff, "https://recipeprinter.com").replace(/^x-safari-https:/, "https:"));
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      expect(seedPrintHandoff()).toBe(true);
      expect(anonymousOwnerId()).toBe(SAFARI_ID);
      expect(rememberedImportUsage()?.used).toBe(2);
    }
  });
});
