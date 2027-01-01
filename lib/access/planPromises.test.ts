import { describe, expect, it } from "vitest";
import { ON_CARDS, PLANS, placeIncludes, type Capability, type PlanId } from "@/lib/access/plans";
import {
  NO_BRANDING_BENEFIT,
  PRO_BENEFIT_BY_REASON,
  PRO_BENEFITS,
  STUDIO_ADDS,
  STUDIO_BENEFITS,
  STUDIO_BOOKS_BENEFIT,
  STUDIO_COLLECT_BENEFIT,
  STUDIO_DESIGN_BENEFIT,
  STUDIO_DOWNLOAD_BENEFIT,
  STUDIO_INCLUDES_PRO_BENEFIT,
  UNLIMITED_IMPORTS_BENEFIT,
  proLedBenefit,
  type ProLedBenefit,
} from "@/lib/planBenefits";

/* What a plan advertises is what it unlocks, both ways. accessContract.test.ts
 * pins what each account may do; nothing tied the lines a customer reads
 * before paying (lib/planBenefits) to those rules, so a gate could move and
 * the pricing page go on selling it, or a plan gain something nobody is told.
 *
 * Adding a benefit line or a capability fails here until it's named below. */

/** The capability each advertised line sells. */
const SELLS: Record<string, Capability> = {
  [PRO_BENEFIT_BY_REASON.multi_recipe]: "several_recipes",
  [PRO_BENEFIT_BY_REASON.card_size]: "large_card_sizes",
  [PRO_BENEFIT_BY_REASON.theme]: "premium_themes",
  [PRO_BENEFIT_BY_REASON.font_size]: "customize",
  [UNLIMITED_IMPORTS_BENEFIT]: "unlimited_imports",
  [NO_BRANDING_BENEFIT]: "no_branding",
  [STUDIO_DESIGN_BENEFIT]: "book_design",
  [STUDIO_DOWNLOAD_BENEFIT]: "book_download",
  [STUDIO_COLLECT_BENEFIT]: "collect_recipes",
  // Starting books is free. What Studio adds is finishing any number of them.
  [STUDIO_BOOKS_BENEFIT]: "book_download",
};

/** The same for the shorter list in the upgrade dialog, which is what most buyers read. */
const DIALOG_SELLS: Record<ProLedBenefit, Capability> = {
  multi_recipe: "several_recipes",
  card_size: "large_card_sizes",
  theme: "premium_themes",
  imports: "unlimited_imports",
  branding: "no_branding",
};

const includes = (plan: PlanId) => PLANS.find(({ id }) => id === plan)!.includes;

/** Free wherever it's used, so no plan should be selling it. */
const freeEverywhere = (capability: Capability) =>
  [ON_CARDS, { kind: "book", bought: false } as const].every((place) => placeIncludes(place).includes(capability));

/** What a plan has that the one below doesn't, less what everyone has. */
const addedBy = (plan: PlanId, below: PlanId) =>
  includes(plan).filter((capability) => !includes(below).includes(capability) && !freeEverywhere(capability));

describe("what a plan advertises is what it unlocks", () => {
  it.each([
    { plan: "pro", below: "free", lines: PRO_BENEFITS },
    { plan: "studio", below: "pro", lines: STUDIO_ADDS },
  ] as const)("$plan sells everything it adds, and nothing it doesn't", ({ plan, below, lines }) => {
    for (const line of lines) expect(SELLS, `"${line}" has no rule behind it`).toHaveProperty([line]);
    const sold = new Set(lines.map((line) => SELLS[line]));
    expect([...sold].sort()).toEqual([...addedBy(plan, below)].sort());
  });

  it.each(Object.entries(DIALOG_SELLS) as Array<[ProLedBenefit, Capability]>)("the upgrade dialog's %s line is Pro's to sell", (line, capability) => {
    expect(proLedBenefit(line)).toBeTruthy();
    expect(addedBy("pro", "free")).toContain(capability);
  });

  it("Studio's promise of everything in Pro holds", () => {
    expect(STUDIO_BENEFITS).toContain(STUDIO_INCLUDES_PRO_BENEFIT);
    expect(includes("studio")).toEqual(expect.arrayContaining([...includes("pro")]));
  });
});
