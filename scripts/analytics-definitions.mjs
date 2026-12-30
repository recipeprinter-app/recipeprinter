/**
 * What the reports count, in one place, so two of them can't disagree about
 * who a visitor, a buyer or a sale is. docs/analytics.md says each in words;
 * a report imports it from here and never writes its own
 * (scripts/analytics-definitions.test.mjs).
 */

/** Us: `?internal` sessions, people marked internal, and the internal cohort. */
export const NOT_INTERNAL =
  "coalesce(toString(properties.internal), '') != 'true' and coalesce(toString(person.properties.is_internal), '') != 'true' and person_id not in cohort 428910";

/** Towns that are Meta, AWS, Microsoft and Google data centers, not places
 *  many cooks browse from. */
const DATA_CENTER_TOWNS = [
  "Ashburn", "Boardman", "Boydton", "Council Bluffs", "The Dalles", "Prineville",
  "Forest City", "Altoona", "Fort Worth", "Papillion", "Los Lunas", "Luleå", "Clonee",
];
const USED_IT = "'recipe_import_started', 'recipe_imported', 'print_attempt', 'card_download_started', 'cookbook_workspace_entered', 'purchase_started'";

/**
 * Leaves out link checkers and crawlers, for counting VISITORS only: nobody
 * else is affected, because a robot doesn't import. Someone in one of those
 * towns who used the site is a cook and stays (7 of Ashburn's 51 people did).
 */
export function notDataCenter(from) {
  return `person_id not in (
    select person_id from events where ${from}
    group by person_id
    having countIf(properties.$geoip_city_name in (${DATA_CENTER_TOWNS.map((town) => `'${town}'`).join(", ")})) > 0
      and countIf(event in (${USED_IT})) = 0)`;
}

/** RevenueCat's events, which reached PostHog from this moment. */
export const REVENUECAT_SINCE = "2026-12-06";
/** Partner and support grants, which nobody paid for. */
export const NOT_PROMO = "coalesce(toString(properties.product_id), '') not like 'rc_promo%'";
export const NEW_SALE = "event in ('rc_initial_purchase_event', 'rc_non_subscription_purchase_event')";
export const RENEWAL = "event = 'rc_renewal_event'";

/** The product line RevenueCat's product id belongs to, as the site names it. */
export function productOf(productId) {
  const id = String(productId ?? "");
  if (id.startsWith("gift_")) return "gift";
  if (id.startsWith("studio_addon")) return "studio_addon";
  return ["import_pack", "cookbook", "studio", "pro"].find((product) => id.startsWith(product)) ?? "other";
}

/** Bought a plan for themselves, by either record: the browser misses sales
 *  whose tab closed, and RevenueCat's events start 2026-12-06. */
export function bought(product) {
  return `((event = 'purchase_completed' and toString(properties.product) = '${product}' and coalesce(toString(properties.gift), '') != 'true')
    or (${NEW_SALE} and toString(properties.product_id) like '${product}\\\\_%'))`;
}

/** Did something with a recipe, rather than only opening the site. */
export const USED_A_RECIPE =
  "event in ('recipe_imported', 'print_attempt', 'card_download_started', 'cookbook_export_download_started', 'saved_work_edited')";

/**
 * People whose first import was between `from` and `to` days before `end`, and
 * how many of them used a recipe again on a later day within 30 days. `to` is
 * 30 or more, so everyone counted has had their 30 days.
 */
export function returnedWithin30Days(end, from, to) {
  if (to < 30) throw new Error("These people haven't had 30 days to come back.");
  return `select count(), countIf(again) from (
    select first.who as who, countIf(${USED_A_RECIPE}
      and toDate(events.timestamp) > toDate(first.start) and events.timestamp <= first.start + interval 30 day) > 0 as again
    from events join (
      select person_id as who, min(timestamp) as start from events
      where event = 'recipe_imported' and ${NOT_INTERNAL} group by person_id
      having start > ${end} - interval ${from} day and start <= ${end} - interval ${to} day
    ) as first on first.who = events.person_id
    where events.timestamp > ${end} - interval ${from} day group by who)`;
}

/** Each person's first source and landing page, read from their EVENTS. The
 *  person's own properties said Direct for one in five signed-in people until
 *  the first-touch release (docs/analytics.md, release dates). */
export const FIRST_TOUCH = `
  select person_id,
    argMinIf(toString(properties.first_traffic_source), timestamp, properties.first_traffic_source is not null) as source,
    argMinIf(toString(properties.first_traffic_source_category), timestamp, properties.first_traffic_source_category is not null) as category,
    argMinIf(toString(properties.first_landing_page), timestamp, properties.first_landing_page is not null) as landing
  from events where event not like 'rc_%' group by person_id`;

/** Releases that change what an event means, so a comparison across one isn't
 *  like for like. The same dates, in words, are in docs/analytics.md. */
export const DEFINITION_CHANGES = [
  ["2026-10-26", "Imports into a cookbook are labelled (`context`); before, they count as card imports."],
  ["2026-12-06", "RevenueCat's sales, renewals and losses start arriving in PostHog."],
  ["2026-12-12", "Studio goes on sale and replaces the one-time cookbook for new books."],
  ["2026-12-30", "Every upgrade event carries its prompt; Continue in Settings stops counting twice."],
  ["2026-12-30", "Coming back to saved work, and editing it, start being recorded."],
];

/** The changes that fall inside a window of `days` days (twice, when it is
 *  compared with the one before). */
export function changesWithin(days, now = Date.now()) {
  const since = now - days * 24 * 60 * 60 * 1000;
  return DEFINITION_CHANGES.filter(([date]) => Date.parse(date) > since && Date.parse(date) <= now);
}

const HOUR = 60 * 60 * 1000;

/**
 * Matches RevenueCat's sales to the site's purchase_completed: by the
 * payment's id where the site sent one, otherwise the same person buying the
 * same product within an hour. Each record is used once.
 *
 * `sales`: { id, person, product, at }; `purchases`: { transactionId?, person,
 * product, gift, at }, times in milliseconds.
 */
export function reconcile(sales, purchases) {
  const left = [...purchases];
  const matched = [];
  const take = (sale, how, test) => {
    const at = left.findIndex(test);
    if (at < 0) return false;
    matched.push({ sale, purchase: left.splice(at, 1)[0], how });
    return true;
  };
  const rest = sales.filter((sale) => !take(sale, "payment id", (p) => Boolean(p.transactionId) && p.transactionId === sale.id));
  const onlyRevenueCat = rest.filter(
    (sale) =>
      !take(sale, "person and time", (p) =>
        p.person === sale.person && (p.gift ? "gift" : p.product) === sale.product && Math.abs(p.at - sale.at) <= HOUR),
  );
  return { matched, onlyRevenueCat, onlySite: left };
}
