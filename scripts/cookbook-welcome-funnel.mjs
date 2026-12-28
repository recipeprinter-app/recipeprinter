/**
 * What new cookbooks led to, by the welcome their maker first saw, for
 * scripts/cookbook-welcome-report.mjs. Pure, so who counts is tested.
 *
 * An event: { person, t (seconds), event, version, recipeCount, via, product, productId, gift }.
 * A person counts from the first welcome they saw over an empty cookbook, and
 * only if they had never imported a recipe before it.
 */
export const RECIPE_DAYS = 1;
export const STUDIO_DAYS = 7;
const DAY = 86400;

const boughtStudio = (e) =>
  !e.gift &&
  ((e.event === "purchase_completed" && e.product === "studio") ||
    // RevenueCat's own record, for a checkout whose tab closed first.
    (e.event === "rc_initial_purchase_event" && /studio/i.test(e.productId ?? "") && !/^rc_promo_/.test(e.productId)));

export function welcomeFunnel(events, { now = Infinity } = {}) {
  const people = new Map();
  for (const event of events) {
    if (!people.has(event.person)) people.set(event.person, []);
    people.get(event.person).push(event);
  }
  const empty = () => ({ opened: 0, addPressed: 0, lookedAround: 0, closed: 0, recipePeople: 0, addedRecipe: 0, studioPeople: 0, checkout: 0, studio: 0 });
  const out = { tour: empty(), one_screen: empty() };
  for (const own of people.values()) {
    own.sort((a, b) => a.t - b.t);
    const first = own.find((e) => e.event === "cookbook_welcome_shown");
    if (!first || Number(first.recipeCount) > 0) continue;
    if (own.some((e) => e.event === "recipe_imported" && e.t < first.t)) continue;
    const row = out[first.version === "one_screen" ? "one_screen" : "tour"];
    const within = (days) => own.filter((e) => e.t >= first.t && e.t <= first.t + days * DAY);
    row.opened += 1;
    // Their answer to that welcome: the first of the three.
    const answer = own.find(
      (e) => e.t >= first.t && (e.event === "cookbook_welcome_add_pressed" || e.event === "cookbook_onboarding_dismissed"),
    );
    row.addPressed += answer?.event === "cookbook_welcome_add_pressed";
    row.lookedAround += answer?.via === "look_around";
    row.closed += answer?.via === "close";
    if (first.t + RECIPE_DAYS * DAY <= now) {
      row.recipePeople += 1;
      row.addedRecipe += within(RECIPE_DAYS).some((e) => e.event === "recipe_imported");
    }
    if (first.t + STUDIO_DAYS * DAY <= now) {
      const after = within(STUDIO_DAYS);
      row.studioPeople += 1;
      row.checkout += after.some((e) => e.event === "purchase_started" && e.product === "studio" && !e.gift);
      row.studio += after.some(boughtStudio);
    }
  }
  return out;
}
