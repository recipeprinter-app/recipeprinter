// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { packPrintHandoff, printHandoffUrl } from "@/lib/printHandoff";
import type { ProjectMeta } from "@/lib/project";
import type { QueueItem } from "@/types/recipe";

/**
 * A print hand-off link carries the cook's recipes after `#rp=`. PostHog reads
 * the page's address itself for every event, the session's entry page, the
 * person's first page and each recording, so from 2026-12-09 to 12-29 the deck
 * reached it on 364 events. Runs the real posthog-js, not a mock, because it is
 * the library that adds those addresses.
 *
 * The other half matters as much: the addresses that help find a problem (the
 * recipe's own page, which part of a page a link opened, that this tab was a
 * hand-off) and everything a recording holds must still arrive.
 */
vi.mock("@/lib/appEnvironment", () => ({ isProductionRuntime: () => true }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

type Captured = { event: string; properties: Record<string, unknown> };

/** One for the file: posthog-js loads once and keeps the `fetch` it found. */
const network = vi.fn(
  async (_address: string) => new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }),
);

async function bootAt(address: string) {
  window.history.replaceState(null, "", address);
  vi.stubGlobal("fetch", network);
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  vi.useFakeTimers();
  const { initAnalytics, track } = await import("./analytics");
  initAnalytics();
  await vi.runAllTimersAsync();
  vi.useRealTimers();
  const { default: posthog } = await import("posthog-js");
  for (let i = 0; i < 100 && !posthog.__loaded; i++) await new Promise((r) => setTimeout(r, 20));
  expect(posthog.__loaded).toBe(true);
  const captured: Captured[] = [];
  posthog.on("eventCaptured", (event: Captured) => captured.push(event));
  return { posthog, track, captured };
}

function handoffAddress(): string {
  const items = [{ id: "a", recipe: { title: "Grandma's pie" } }] as unknown as QueueItem[];
  const link = new URL(
    printHandoffUrl(packPrintHandoff(items, {} as ProjectMeta, new Map()), "https://www.recipeprinter.com").replace(
      "x-safari-https:",
      "https:",
    ),
  );
  return `${link.pathname}${link.search}${link.hash}`;
}

const RECIPE_PAGE = "https://example.com/pie?servings=8#recipe";

describe("the address PostHog records", () => {
  test("never carries a print link's recipes, and keeps everything else", async () => {
    const address = handoffAddress();
    const deck = address.slice(address.indexOf("#rp=") + 4);
    expect(deck.length).toBeGreaterThan(50);
    const { posthog, track, captured } = await bootAt(address);

    track("recipe_import_started", { source: "url", url: RECIPE_PAGE });
    const page = window.location.href;
    // The shapes posthog's recorder sends: page addresses in the clear, page
    // contents compressed to a string, and small changes in the clear.
    const compressed = "\u001f\u008b page contents";
    const typed = { type: 3, data: { source: 0, texts: [{ id: 4, value: "2 cups flour" }] } };
    posthog.capture("$snapshot", {
      $snapshot_data: [
        { type: 4, data: { href: page, width: 390, height: 844 } },
        { type: 5, data: { tag: "$pageview", payload: { href: page } } },
        { type: 2, data: compressed, cv: "2024-10" },
        typed,
      ],
    });

    const sent = JSON.stringify(captured);
    expect(sent).not.toContain(deck);
    expect(sent).not.toContain("#rp=");

    const started = captured.find((event) => event.event === "recipe_import_started");
    expect(started?.properties.$current_url).toBe(`${window.location.origin}/print?print=1&handoff=1`);
    expect(started?.properties.url).toBe(RECIPE_PAGE);
    expect(started?.properties.$session_id).toBeTruthy();
    expect(captured.find((event) => event.event === "$snapshot")?.properties.$snapshot_data).toEqual([
      { type: 4, data: { href: `${window.location.origin}/print?print=1&handoff=1`, width: 390, height: 844 } },
      { type: 5, data: { tag: "$pageview", payload: { href: `${window.location.origin}/print?print=1&handoff=1` } } },
      { type: 2, data: compressed, cv: "2024-10" },
      typed,
    ]);
  });

  // PostHog asks for feature flags by itself, when someone signs in for one, and
  // that request carries the first address they opened, past `before_send`.
  test("never goes out with a request for feature flags, which we don't use", async () => {
    const address = handoffAddress();
    const { posthog } = await bootAt(address);
    posthog.identify("account-1");
    posthog.reloadFeatureFlags();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const asked = network.mock.calls.map(([url]) => String(url));
    // It is reaching the network, for its settings.
    expect(asked.some((url) => url.includes("/config"))).toBe(true);
    expect(asked.filter((url) => url.includes("/flags"))).toEqual([]);
  });

  test("keeps which part of a page a link opened", async () => {
    const { track, captured } = await bootAt("/account?from=menu#plan");
    track("recipe_imported", { source: "url" });
    expect(captured.find((event) => event.event === "recipe_imported")?.properties.$current_url).toBe(
      `${window.location.origin}/account?from=menu#plan`,
    );
  });
});
