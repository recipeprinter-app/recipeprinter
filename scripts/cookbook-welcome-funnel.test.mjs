import { describe, expect, it } from "vitest";
import { welcomeFunnel } from "./cookbook-welcome-funnel.mjs";

const DAY = 86400;
const shown = (person, t, extra = {}) => ({ person, t, event: "cookbook_welcome_shown", version: "one_screen", recipeCount: "0", ...extra });
const did = (person, t, event, extra = {}) => ({ person, t, event, ...extra });

describe("welcomeFunnel", () => {
  it("counts each person once, under the welcome they saw first", () => {
    const r = welcomeFunnel([shown("a", 10, { version: undefined }), shown("a", 20), shown("b", 10), shown("b", 30)]);
    expect([r.tour.opened, r.one_screen.opened]).toEqual([1, 1]);
  });

  it("leaves out anyone who already had a recipe", () => {
    const r = welcomeFunnel([did("a", 1, "recipe_imported"), shown("a", 10), shown("b", 10, { recipeCount: "4" })]);
    expect(r.one_screen.opened).toBe(0);
  });

  it("counts what followed only inside its days", () => {
    const r = welcomeFunnel([
      shown("in", 0), did("in", DAY - 1, "recipe_imported"), did("in", 7 * DAY - 1, "purchase_completed", { product: "studio" }),
      shown("late", 0), did("late", DAY + 1, "recipe_imported"), did("late", 7 * DAY + 1, "purchase_completed", { product: "studio" }),
    ]).one_screen;
    expect([r.recipePeople, r.addedRecipe, r.studioPeople, r.studio]).toEqual([2, 1, 2, 1]);
  });

  it("waits for a person's days to pass before counting them", () => {
    const r = welcomeFunnel([shown("a", 0)], { now: 2 * DAY }).one_screen;
    expect([r.opened, r.recipePeople, r.studioPeople]).toEqual([1, 1, 0]);
  });

  it("counts a Studio sale from either record, never a gift, a grant or Pro", () => {
    const buys = [
      ["purchase_completed", { product: "studio" }], ["rc_initial_purchase_event", { productId: "studio_monthly" }],
      ["purchase_completed", { product: "studio", gift: true }], ["purchase_completed", { product: "pro" }],
      ["rc_initial_purchase_event", { productId: "rc_promo_studio_monthly" }],
    ];
    const r = welcomeFunnel(buys.flatMap(([event, extra], i) => [shown(`p${i}`, 0), did(`p${i}`, 5, event, extra)])).one_screen;
    expect([r.opened, r.studio]).toEqual([5, 2]);
  });

  it("reads the answer to the welcome from its first press", () => {
    const r = welcomeFunnel([
      // The Add dialog closed afterwards is not an answer to the welcome.
      shown("a", 0), did("a", 1, "cookbook_welcome_add_pressed"), did("a", 2, "cookbook_onboarding_dismissed", { via: "close" }),
      shown("b", 0), did("b", 1, "cookbook_onboarding_dismissed", { via: "look_around" }),
      shown("c", 0), did("c", 1, "cookbook_onboarding_dismissed", { via: "close" }),
    ]).one_screen;
    expect([r.addPressed, r.lookedAround, r.closed]).toEqual([1, 1, 1]);
  });
});
