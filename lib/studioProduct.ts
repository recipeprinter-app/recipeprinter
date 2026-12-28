/**
 * RecipePrinter Studio: the plan above Pro, for designing and downloading
 * cookbooks ("Free, Pro and Studio: consolidated plan", the Claude Doc;
 * docs/engineering-roadmap.md row 32).
 *
 * Studio is on sale everywhere, for good, since 2026-12-12. An active
 * `studio` entitlement grants everything Studio includes
 * (lib/access/plans.ts).
 */
/** The RevenueCat entitlement, mirrored by CookPilot's webhook into
    `recipePrinterEntitlements` like `pro`. Studio products are attached to
    both `studio` and `pro` in RevenueCat. */
export const RECIPEPRINTER_STUDIO_ENTITLEMENT_ID = "studio";

export type StudioBillingCycle = "monthly" | "annual";

/** RevenueCat product (and package) ids, the same in staging and production. */
export const RECIPEPRINTER_STUDIO_PRODUCT_IDS = {
  monthly: "studio_monthly",
  annual: "studio_annual",
} as const satisfies Record<StudioBillingCycle, string>;

/** The RevenueCat offering that sells Pro and Studio once Studio is live
    (`plans_2027`, set up in staging for the 2026-12-10 sandbox; production gets
    the same on Amelia's go-ahead). Its packages are named like their products. */
export const RECIPEPRINTER_STUDIO_OFFERING_ID = "plans_2027";

export function studioProductId(cycle: StudioBillingCycle): string {
  return RECIPEPRINTER_STUDIO_PRODUCT_IDS[cycle];
}

export function studioPackageId(cycle: StudioBillingCycle): string {
  return RECIPEPRINTER_STUDIO_PRODUCT_IDS[cycle];
}

/** USD list prices, for copy written in dollars (lib/priceCurrency.ts
    localizes them). */
export const STUDIO_PRICE_FALLBACKS = {
  monthly: "$9.99",
  annual: "$79.99",
} as const satisfies Record<StudioBillingCycle, string>;

/** The period Studio opens on wherever it leads or is picked on its own:
    Monthly (Amelia, 2026-12-10). Beside Pro under one switch it follows Pro's
    (lib/upgradeOffer.ts `openingCycles`). */
export const DEFAULT_STUDIO_CYCLE: StudioBillingCycle = "monthly";

/** The non-renewing gift sold as "Gift a Cookbook" after launch: two months
    of Studio from the day it's redeemed. */
export const GIFT_STUDIO_TWO_MONTHS_PRODUCT_ID = "gift_studio_2mo";

/** Whether a locked book's Download sells Studio rather than one book: there's
    no gift credit or partner unlock to spend (decisions D3, D7). */
export function downloadSellsStudio(hasGiftCredit: boolean, isPartner: boolean): boolean {
  return !hasGiftCredit && !isPartner;
}

/**
 * How monthly Studio can be used for one book, said where someone decides (the
 * pricing page, the cookbook pages). Monthly only: annual is a year chosen on
 * purpose. It promises nothing we do for them: the reminder after a download
 * was removed (Amelia, 2026-12-23).
 */
export const STUDIO_MONTHLY_NOTE =
  "Use it for as long as your cookbook takes, then switch to Pro or cancel from Settings.";
