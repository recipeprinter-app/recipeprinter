import { afterEach, describe, expect, test, vi } from "vitest";

/**
 * Collect recipes is sold wherever Studio's features are listed, and nowhere
 * until it is on (lib/collectRecipesLive.ts): a page can't promise a link
 * nobody can make.
 */
const COLLECTING = /\bone (shareable )?link\b|\ba link to collect|recipe collecting|share a link with|collect (everyone's )?recipes from everyone/i;

async function copyIn(environment: "production" | "staging"): Promise<Record<string, string>> {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_APP_ENV", environment);
  const benefits = await import("@/lib/planBenefits");
  const facts = await import("@/lib/marketingFacts");
  const seo = await import("@/lib/seo");
  const { SEO_LANDING_PAGES } = await import("@/lib/seoLandingPages");
  const { HOME_HIGHLIGHTS } = await import("@/lib/homeUseCases");
  const { STUDIO_ADDON_CARDS } = await import("@/lib/studioUpgradeCopy");
  const pages = Object.fromEntries(SEO_LANDING_PAGES.map((page) => [`/${page.slug}`, JSON.stringify(page)]));
  return {
    "every plan list": benefits.STUDIO_BENEFITS.join(". "),
    "plan cards": benefits.STUDIO_ADDS.join(". "),
    "the Studio phrase": facts.STUDIO_INCLUDES_PHRASE,
    "the cost phrase": facts.STUDIO_COST_INCLUDES_PHRASE,
    "the add-on dialog": STUDIO_ADDON_CARDS.title,
    "the homepage": JSON.stringify(HOME_HIGHLIGHTS),
    faq: JSON.stringify(seo.FAQ),
    "llms.txt": await (await import("@/app/llms.txt/route")).GET().text(),
    ...pages,
  };
}

afterEach(() => vi.unstubAllEnvs());

describe("Collect recipes in Studio's copy", () => {
  test("where it's live, every list of Studio's features has it", async () => {
    const copy = await copyIn("staging");
    const sells = ["every plan list", "plan cards", "the Studio phrase", "the cost phrase", "faq", "llms.txt", "/cookbook-maker", "/family-recipe-book", "/bridal-shower-recipe-book", "/recipe-book-gift", "/collect-recipes", "the homepage"];
    for (const place of sells) expect(copy[place], place).toMatch(COLLECTING);
    expect(copy["the add-on dialog"]).toMatch(/collect/i);
  }, 30_000);

  test("where it isn't, nothing mentions it", async () => {
    for (const [place, words] of Object.entries(await copyIn("production"))) {
      expect(words, place).not.toMatch(COLLECTING);
    }
  }, 30_000);
});
