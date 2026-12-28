import { describe, expect, it } from "vitest";
import {
  accessFor,
  canUse,
  MIRRORED_ENTITLEMENT_IDS,
  OWNS_NOTHING,
  PLANS,
  ownershipFromEntitlementIds,
  planFor,
  planOf,
  plansFromEntitlementIds,
  plansOnSale,
  type Feature,
  type Ownership,
  type Place,
  type PlanId,
} from "@/lib/access/plans";
import mirroredEntitlements from "@/lib/access/mirroredEntitlements.json";
import entitlementCapabilities from "@/lib/access/entitlementCapabilities.json";
import { isPremiumTemplate } from "@/lib/premiumTemplates";
import { isProOnlyCardSize } from "@/lib/printTemplates";
import { downloadSellsStudio } from "@/lib/studioProduct";
import type { RecipePrintTemplate } from "@/types/recipe";

/* Every feature gate asks lib/access/plans.ts. Before it, each gate was its
 * own function (hasTemplateOrProEntitlement, canUseCardSize,
 * hasMultiRecipeEntitlement, the cookbook unlock, the book cap's Pro
 * exception). What those answered on 2026-12-07 is written out in `before`,
 * and launching Studio is checked against it so nobody already here lost
 * anything. Purchases are where a mistake takes away something paid for, so
 * all of it is pinned. */

const owns = (plans: PlanId[] = [], themes: RecipePrintTemplate[] = []): Ownership => ({
  plans: new Set(plans),
  ownsTheme: (template) => themes.includes(template),
});

const ACCOUNTS: { name: string; owned: Ownership; pro: boolean }[] = [
  { name: "free (or a Pro that has ended)", owned: OWNS_NOTHING, pro: false },
  { name: "the Heirloom theme alone", owned: owns([], ["heirloom"]), pro: false },
  { name: "Pro", owned: owns(["pro"]), pro: true },
  { name: "Pro and the Heirloom theme", owned: owns(["pro"], ["heirloom"]), pro: true },
];

const FEATURES: Feature[] = [
  { kind: "theme", template: "document" },
  { kind: "theme", template: "heirloom" },
  { kind: "theme", template: "poster" },
  { kind: "card_size", cardSize: "letter" },
  { kind: "card_size", cardSize: "card-6x4" },
  { kind: "customize" },
  { kind: "several_recipes" },
  { kind: "unlimited_imports" },
  { kind: "no_branding" },
  { kind: "large_book" },
  { kind: "book_design", tool: "cover" },
  { kind: "book_design", tool: "chapters" },
  { kind: "book_design", tool: "layout" },
  { kind: "book_download" },
  { kind: "collect_recipes" },
];

const PLACES: { name: string; place: Place }[] = [
  { name: "on cards", place: { kind: "cards" } },
  { name: "in a book not bought", place: { kind: "book", bought: false } },
  { name: "in a bought book", place: { kind: "book", bought: true } },
];

const label = (feature: Feature) =>
  feature.kind === "theme"
    ? `theme ${feature.template}`
    : feature.kind === "card_size"
      ? `size ${feature.cardSize}`
      : feature.kind === "book_design"
        ? `book_design ${feature.tool}`
        : feature.kind;

/** What the separate gates answered on 2026-12-07, written out as they were. */
function before(account: { owned: Ownership; pro: boolean }, feature: Feature, place: Place): boolean {
  const { owned, pro } = account;
  const book = place.kind === "book";
  const bought = place.kind === "book" && place.bought;
  switch (feature.kind) {
    // hasTemplateOrProEntitlement on cards; cardJobLocks exempted cookbook mode.
    case "theme":
      return book || !isPremiumTemplate(feature.template) || pro || owned.ownsTheme(feature.template);
    // canUseCardSize; exempt in cookbook mode.
    case "card_size":
      return book || !isProOnlyCardSize(feature.cardSize) || pro;
    // Customize's Pro mark and lock, multi-recipe, the import meter: cards only.
    case "customize":
    case "several_recipes":
    case "unlimited_imports":
      return book || pro;
    // brandHidden followed Pro (card downloads, the print footer).
    case "no_branding":
      return book || pro;
    // bookRoomLeft: no cap for a bought book or Pro (12-03); cards have no cap.
    case "large_book":
      return !book || bought || pro;
    // Covers, chapters and layouts were open in every book, and don't exist on cards.
    case "book_design":
      return book;
    // The cookbook PDF route: the book's own unlock, nothing else.
    case "book_download":
      return bought;
    // Didn't exist then, so nobody had it to lose (2026-12-20).
    case "collect_recipes":
      return false;
  }
}

describe("what each plan includes", () => {
  it("a bought book keeps everything with no plan, and a book's download is never Pro's to give", () => {
    for (const feature of FEATURES) {
      expect(canUse(OWNS_NOTHING, feature, { kind: "book", bought: true }), label(feature)).toBe(true);
    }
    expect(canUse(owns(["pro"]), { kind: "book_download" }, { kind: "book", bought: false })).toBe(false);
  });

  it("plans come from live entitlement ids", () => {
    expect(Array.from(plansFromEntitlementIds(["pro", "template_heirloom"]))).toEqual(["pro"]);
    expect(Array.from(plansFromEntitlementIds(["template_heirloom", "cookbook"]))).toEqual([]);
    expect(ACCOUNTS.map(({ owned }) => planOf(owned))).toEqual(["free", "free", "pro", "pro"]);
  });

  it("an Access answers as canUse does where it was made", () => {
    for (const account of [...ACCOUNTS, ...STUDIO_ACCOUNTS]) {
      for (const { place } of PLACES) {
        const access = accessFor(account.owned, place);
        for (const feature of FEATURES) expect(access.can(feature)).toBe(canUse(account.owned, feature, place));
      }
    }
  });
});

/* Studio. Every account above, and every way of holding Studio: bought (which
 * RevenueCat attaches to both `studio` and `pro`), promotional (a grant
 * carries only `studio`, sandbox 2026-12-10), or on top of a Pro that's still
 * renewing (a gift of Studio to a Pro member). */
const STUDIO_ACCOUNTS: { name: string; owned: Ownership }[] = [
  { name: "Studio (studio + pro)", owned: ownershipFromEntitlementIds(["studio", "pro"]) },
  { name: "promotional Studio alone", owned: ownershipFromEntitlementIds(["studio"]) },
  { name: "Studio and the Heirloom theme", owned: ownershipFromEntitlementIds(["studio", "pro", "template_heirloom"]) },
];

describe("Studio", () => {
  it("holding studio grants every capability everywhere", () => {
    const missing: string[] = [];
    for (const account of STUDIO_ACCOUNTS) {
      expect(planOf(account.owned)).toBe("studio");
      for (const { name: where, place } of PLACES) {
        for (const feature of FEATURES) {
          if (!canUse(account.owned, feature, place)) missing.push(`${account.name}, ${label(feature)} ${where}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("adding an entitlement never removes a capability, anywhere", () => {
    const pieces = ["pro", "studio", "template_heirloom"];
    const subsets = pieces.reduce<string[][]>((all, piece) => [...all, ...all.map((set) => [...set, piece])], [[]]);
    const lost: string[] = [];
    for (const smaller of subsets) {
      for (const larger of subsets.filter((set) => smaller.every((id) => set.includes(id)))) {
        for (const { name: where, place } of PLACES) {
          for (const feature of FEATURES) {
            const before = canUse(ownershipFromEntitlementIds(smaller), feature, place);
            const after = canUse(ownershipFromEntitlementIds(larger), feature, place);
            if (before && !after) lost.push(`[${smaller}] -> [${larger}], ${label(feature)} ${where}`);
          }
        }
      }
    }
    expect(lost).toEqual([]);
  });

  // D11, the no-loss check in code: Studio took nothing from anyone already
  // here (what the gates answered before it, `before`), on cards or in a book
  // they had bought. An unbought book is a preview, whenever it was started
  // (Amelia, 2026-12-27; until then one started before launch kept its tools).
  // Any other loss fails here by name.
  it("launching Studio takes nothing from any account, on cards or in a bought book", () => {
    const existing = PLACES.filter(({ place }) => place.kind === "cards" || place.bought);
    const lost: string[] = [];
    for (const account of [...ACCOUNTS, { name: "Studio", owned: owns(["studio"]), pro: true }]) {
      for (const { name: where, place } of existing) {
        for (const feature of FEATURES) {
          if (before(account, feature, place) && !canUse(account.owned, feature, place)) {
            lost.push(`${account.name}|${label(feature)}|${where}`);
          }
        }
      }
    }
    expect(lost).toEqual([]);
  });

  it("a place gives only what the plan settled (D13)", () => {
    const table = (owned: Ownership) =>
      Object.fromEntries(
        PLACES.map(({ name, place }) => [
          name,
          FEATURES.filter((feature) => canUse(owned, feature, place)).map(label),
        ]),
      );
    const proFeatures = [
      "theme document",
      "theme heirloom",
      "theme poster",
      "size letter",
      "size card-6x4",
      "customize",
      "several_recipes",
      "unlimited_imports",
      "no_branding",
      "large_book",
    ];
    const design = ["book_design cover", "book_design chapters", "book_design layout"];
    expect(table(OWNS_NOTHING)).toEqual({
      "on cards": ["theme document", "size letter", "large_book"],
      // A preview: choose recipes and page through them, no cap.
      "in a book not bought": ["theme document", "size letter", "several_recipes", "large_book"],
      "in a bought book": [...proFeatures, ...design, "book_download", "collect_recipes"],
    });
    expect(table(owns(["pro"]))).toEqual({
      "on cards": proFeatures,
      "in a book not bought": proFeatures,
      "in a bought book": [...proFeatures, ...design, "book_download", "collect_recipes"],
    });
    // A legacy theme stays its owner's in a book as on cards.
    expect(canUse(owns([], ["heirloom"]), { kind: "theme", template: "heirloom" }, { kind: "book", bought: false })).toBe(true);
  });

  it("the dialog offers Studio for book design and downloads, and Pro for the rest", () => {
    expect(FEATURES.map((feature) => `${label(feature)}: ${planFor(feature)}`)).toEqual([
      "theme document: null",
      "theme heirloom: pro",
      "theme poster: pro",
      "size letter: null",
      "size card-6x4: pro",
      "customize: pro",
      "several_recipes: pro",
      "unlimited_imports: pro",
      "no_branding: pro",
      "large_book: pro",
      "book_design cover: studio",
      "book_design chapters: studio",
      "book_design layout: studio",
      "book_download: studio",
      "collect_recipes: studio",
    ]);
    expect(plansOnSale().map((plan) => plan.id)).toEqual(["free", "pro", "studio"]);
    expect(Array.from(plansFromEntitlementIds(["studio", "pro"])).sort()).toEqual(["pro", "studio"]);
  });
});

/* A gift credit or a partner unlock pays for the book itself; every other
   locked book is Studio's to download. */
describe("what a locked book's Download sells", () => {
  it.each([
    { credit: false, partner: false, studio: true },
    { credit: true, partner: false, studio: false },
    { credit: false, partner: true, studio: false },
    { credit: true, partner: true, studio: false },
  ])("gift credit $credit, partner $partner: Studio $studio", ({ credit, partner, studio }) => {
    expect(downloadSellsStudio(credit, partner)).toBe(studio);
  });
});

describe("the mirrored entitlement list", () => {
  it("is every retired theme and every plan, and matches the copy CookPilot checks itself against", () => {
    expect(MIRRORED_ENTITLEMENT_IDS).toEqual(mirroredEntitlements);
    expect(MIRRORED_ENTITLEMENT_IDS).toContain("studio");
  });

  it("CookPilot's capabilities file is the plan table (lib/access/entitlementCapabilities.json, Release E)", () => {
    // CookPilot decides unlimited imports, its photo and AI limits and a
    // partner's commission kind from its copy of this file
    // (functions/src/recipePrinterEntitlementCapabilities.json), held to it by
    // its own test; scripts/env-drift-check.mjs compares the two copies.
    const fromPlans = Object.fromEntries(PLANS.filter((plan) => plan.entitlement).map((plan) => [plan.entitlement, [...plan.includes]]));
    expect(entitlementCapabilities).toEqual(fromPlans);
  });
});

describe("card locks inside a book", () => {
  it("a bought book never locks what it gives; a preview does", async () => {
    const { cardJobLocks } = await import("@/lib/access/cardJob");
    const job = { owned: OWNS_NOTHING, cookbookMode: true, template: "heirloom" as const, cardSize: "card-6x4" as const, recipeCount: 3, customized: true };
    expect(cardJobLocks({ ...job, place: { kind: "book", bought: true } }).proLocked, "bought").toBe(false);
    expect(cardJobLocks({ ...job, place: { kind: "book", bought: false } }).proLocked, "preview").toBe(true);
  });
});
