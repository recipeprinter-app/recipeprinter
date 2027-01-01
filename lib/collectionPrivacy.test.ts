// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import nextConfig from "@/next.config.mjs";

/**
 * A collection's link (`/c/{token}`) is its whole secret, and the people who
 * open it never signed up for anything. Nothing sent to PostHog may carry the
 * token, and a recording of the page may not show who wrote what.
 */
const TOKEN = "DwKtL_xcO83tgzM-xy72KQ";
const init = vi.fn();
vi.mock("posthog-js", () => ({
  default: Object.assign(
    Object.fromEntries(
      ["register_for_session", "unregister_for_session", "unregister", "register_once", "register", "get_property", "setPersonProperties", "opt_out_capturing", "opt_in_capturing", "capture"].map(
        (name) => [name, vi.fn()],
      ),
    ),
    { init: (...args: unknown[]) => init(...args) },
  ),
}));
vi.mock("@/lib/appEnvironment", () => ({ isProductionRuntime: () => true }));

type Config = {
  before_send: (event: unknown) => { properties: Record<string, unknown> };
  session_recording: {
    maskAllInputs: boolean;
    maskTextSelector?: string;
    blockSelector?: string;
    maskAttributeFn: (name: string, value: string) => string;
    maskCapturedNetworkRequestFn: (request: { name: string }) => { name: string };
  };
};

async function configAt(path: string): Promise<Config> {
  window.history.replaceState(null, "", path);
  vi.resetModules();
  init.mockClear();
  vi.useFakeTimers();
  const { initAnalytics } = await import("./analytics");
  initAnalytics();
  await vi.runAllTimersAsync();
  vi.useRealTimers();
  await vi.waitFor(() => expect(init).toHaveBeenCalled());
  return init.mock.calls[0][1] as Config;
}

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test"));
afterEach(() => vi.unstubAllEnvs());

describe("a collection's page in PostHog", () => {
  test("no event carries the token that turns its emails off", async () => {
    const config = await configAt("/collection-emails");
    const url = `https://recipeprinter.com/collection-emails#${TOKEN}`;
    const sent = config.before_send({ event: "$pageview", properties: { $current_url: url, $referrer: url.replace("#", "?utm_source=x#") } });
    expect(JSON.stringify(sent)).not.toContain(TOKEN);
    expect(config.session_recording.maskAttributeFn("href", url)).not.toContain(TOKEN);
  });

  test("no event carries the link's token, whatever page it comes from", async () => {
    for (const path of [`/c/${TOKEN}`, "/print?project=1"]) {
      const config = await configAt(path);
      const url = `https://recipeprinter.com/c/${TOKEN}`;
      const event = {
        event: "$pageview",
        properties: {
          $current_url: url,
          $pathname: `/c/${TOKEN}`,
          $referrer: `${url}?a=1`,
          latest_landing_page: `/c/${TOKEN}`,
          $exception_list: [{ stacktrace: { frames: [{ filename: url }] } }],
          photoCount: 2,
          recipe_url: "https://www.youtube.com/c/bingingwithbabish/videos",
        },
        $set_once: { $initial_current_url: url },
      };
      const sent = config.before_send(event);
      expect(JSON.stringify(sent)).not.toContain(TOKEN);
      expect(sent.properties).toMatchObject({
        $pathname: "/c/link",
        photoCount: 2,
        // A site's own `/c/` address is a recipe we may need to look into.
        recipe_url: "https://www.youtube.com/c/bingingwithbabish/videos",
      });
      expect(config.session_recording.maskCapturedNetworkRequestFn({ name: url }).name).not.toContain(TOKEN);
      // The organizer's share buttons carry it too, encoded.
      for (const href of [url, `sms:?&body=${encodeURIComponent(url)}`]) {
        expect(config.session_recording.maskAttributeFn("href", href), href).not.toContain(TOKEN);
      }
    }
  });

  test("the page's title (the cookbook's name) stays out of its events", async () => {
    const event = () => ({ event: "$pageview", properties: { title: "Our Favorite Recipes: add your recipe" } });
    expect((await configAt(`/c/${TOKEN}`)).before_send(event()).properties.title).toBeUndefined();
    expect((await configAt("/pricing")).before_send(event()).properties.title).toBeDefined();
  });

  test("a recording of it hides every word and picture; other pages are as before", async () => {
    const { session_recording: contributor } = await configAt(`/c/${TOKEN}`);
    expect(contributor.maskAllInputs).toBe(true);
    expect(contributor.maskTextSelector).toBe("*");
    document.body.innerHTML = '<img id="photo" src="blob:x">';
    expect(document.getElementById("photo")!.matches(contributor.blockSelector!)).toBe(true);
    for (const name of ["aria-label", "alt", "title"]) {
      expect(contributor.maskAttributeFn(name, "Remove Carol's Lemon Bars")).not.toMatch(/Carol|Lemon/);
    }
    expect(contributor.maskAttributeFn("class", "btn btn-primary")).toBe("btn btn-primary");

    const { session_recording: others } = await configAt("/cookbook-maker");
    expect(others.maskAllInputs).toBe(true);
    // Only what a contributor sent (app/print/features/collect/collectionRecording.test.tsx).
    document.body.innerHTML = '<main><p>Lemon Bars</p><button>Add</button><img src="x"><b data-contributed>Carol</b><img data-contributed-photo></main>';
    const hidden = `${others.maskTextSelector}, ${others.blockSelector}`;
    expect([...document.querySelectorAll(hidden)].map((el) => el.outerHTML)).toEqual([
      '<b data-contributed="">Carol</b>',
      '<img data-contributed-photo="">',
    ]);
    expect(others.maskAttributeFn("aria-label", "Close")).toBe("Close");
  });

  test("opening one, then any other page, never sends its address with a request for flags", async () => {
    // PostHog's own library: that request goes out past `before_send`.
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (url: string, options?: { body?: unknown }) => {
      sent.push(`${url} ${typeof options?.body === "string" ? options.body : ""}`);
      return new Response("{}", { status: 200 });
    });
    const configs = [await configAt(`/c/${TOKEN}`), await configAt("/")];
    const { default: posthog } = await vi.importActual<{
      default: { init: (key: string, config: object, name: string) => { capture: (event: string) => void } };
    }>("posthog-js");
    for (const [index, path] of [`/c/${TOKEN}`, "/"].entries()) {
      window.history.replaceState(null, "", path);
      const quiet = { disable_compression: true, disable_session_recording: true, request_batching: false, opt_out_useragent_filter: true };
      posthog.init("phc_test", { ...configs[index], ...quiet }, `page${index}`).capture("$pageview");
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    vi.unstubAllGlobals();
    // It did talk to PostHog, about both pages.
    expect(sent.filter((request) => request.includes("$pageview"))).toHaveLength(2);
    expect(sent.filter((request) => request.includes("/flags"))).toEqual([]);
    expect(decodeURIComponent(sent.join("\n"))).not.toContain(TOKEN);
  });

  test("a page opened from it isn't told the address it came from", async () => {
    const rules = await nextConfig.headers!();
    const forCollection = rules.filter(({ source }) => source === "/c/:path*" || source === "/:path*");
    const policies = forCollection.flatMap(({ headers }) => headers.filter(({ key }) => key === "Referrer-Policy"));
    // Next applies the last match.
    expect(policies.at(-1)!.value).toBe("strict-origin");
  });
});
