// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";

/**
 * Where someone first came from has to survive to the day they sign in. It was
 * read from the page they happened to sign in on, so 19 of 93 signed-in people
 * were saved as Direct when Google or ChatGPT had sent them (to 2026-12-30),
 * 9 of them buyers. Runs the real posthog-js over separate page loads, because
 * what one load leaves in storage for the next is the thing that matters.
 */
vi.mock("@/lib/appEnvironment", () => ({ isProductionRuntime: () => true }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
  for (const cookie of document.cookie.split("; ")) document.cookie = `${cookie.split("=")[0]}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
});

type Captured = { event: string; properties: Record<string, unknown>; $set?: Record<string, unknown>; $set_once?: Record<string, unknown> };

/** A fresh page load in the same browser. A new tab has no session storage. */
async function load(address: string, referrer: string, { newTab = true } = {}) {
  vi.resetModules();
  if (newTab) window.sessionStorage.clear();
  window.history.replaceState(null, "", address);
  Object.defineProperty(document, "referrer", { configurable: true, value: referrer });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } })),
  );
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  const { default: posthog } = await import("posthog-js");
  const captured: Captured[] = [];
  posthog.on("eventCaptured", (event: Captured) => captured.push(event));
  vi.useFakeTimers();
  const analytics = await import("./analytics");
  analytics.initAnalytics();
  await vi.advanceTimersByTimeAsync(5000);
  vi.useRealTimers();
  for (let i = 0; i < 100 && !posthog.__loaded; i++) await new Promise((r) => setTimeout(r, 20));
  expect(posthog.__loaded).toBe(true);
  return { ...analytics, captured };
}

const once = (captured: Captured[], name: string) => {
  const event = captured.find((one) => one.event === name);
  return { ...(event?.properties.$set_once as object), ...event?.$set_once } as Record<string, unknown>;
};

describe("a person's first source", () => {
  test("is the first visit's, however they come back and wherever they sign in", async () => {
    const first = await load("/paprika-to-cookbook", "https://www.google.com/");
    // Anonymous people have it from their first page, not only once they sign in.
    expect(once(first.captured, "Landing Page")).toMatchObject({
      first_traffic_source: "Google Search",
      first_landing_page: "/paprika-to-cookbook",
    });

    // Back a different day, straight to the print page, and signing in there.
    const later = await load("/print", "");
    later.syncAnalyticsIdentity("uid-a");
    expect(once(later.captured, "$identify")).toMatchObject({
      first_traffic_source: "Google Search",
      first_traffic_source_category: "Search",
      first_landing_page: "/paprika-to-cookbook",
      first_referrer: "https://www.google.com/",
      traffic_source: "Google Search",
    });
  });

  test("starts again for the next person on a shared device", async () => {
    const first = await load("/", "https://www.google.com/");
    first.syncAnalyticsIdentity("uid-a");
    const next = await load("/faq", "https://chatgpt.com/");
    next.syncAnalyticsIdentity(null);
    next.syncAnalyticsIdentity("uid-b");
    expect(once(next.captured, "$identify")).toMatchObject({
      first_traffic_source: "ChatGPT",
      first_landing_page: "/faq",
    });
  });
});
