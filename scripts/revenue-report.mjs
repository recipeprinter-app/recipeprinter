#!/usr/bin/env node
/**
 * Where the money came from, read-only: what RevenueCat billed, which first
 * source, landing page and prompt each new sale traces to, and whether the
 * site and RevenueCat recorded the same sales. The one revenue report;
 * definitions are in docs/analytics.md.
 *
 *   node scripts/revenue-report.mjs        # the last 28 days
 *   node scripts/revenue-report.mjs 7
 *
 * Money is RevenueCat's (USD, before refunds, fees and tax). A source is where a buyer
 * FIRST came from on that browser: it says who sent them, not what made them
 * buy, and one buyer can carry a small group.
 */
import { changesWithin, FIRST_TOUCH, NEW_SALE, NOT_INTERNAL, NOT_PROMO, productOf, reconcile, RENEWAL, REVENUECAT_SINCE } from "./analytics-definitions.mjs";
import { daysArg, hogql, table } from "./posthog-query.mjs";

const days = daysArg(process.argv[2] ?? "28");
const inWindow = `timestamp > now() - interval ${days} day`;
const usd = (amount) => `$${Number(amount ?? 0).toFixed(2)}`;
const day = (at) => new Date(at).toISOString().slice(0, 16).replace("T", " ");
const ms = "toUnixTimestamp(timestamp) * 1000";

const [sales, purchases, renewals, losses, touches, steps] = await Promise.all([
  hogql(`select toString(properties.transaction_id), toString(person_id), toString(properties.product_id), toFloat(properties.revenue), ${ms}
    from events where ${inWindow} and ${NEW_SALE} and ${NOT_PROMO} and ${NOT_INTERNAL} order by timestamp limit 5000`),
  hogql(`select toString(properties.transactionId), toString(person_id), toString(properties.product), coalesce(toString(properties.gift), '') = 'true',
      toString(properties.trigger), ${ms}
    from events where ${inWindow} and event = 'purchase_completed' and timestamp > '${REVENUECAT_SINCE}' and ${NOT_INTERNAL} order by timestamp limit 5000`),
  hogql(`select toString(properties.product_id), count(), sum(toFloat(properties.revenue)) from events
    where ${inWindow} and ${RENEWAL} and ${NOT_PROMO} and ${NOT_INTERNAL} group by 1 order by 3 desc limit 50`),
  hogql(`select toString(properties.product_id), countIf(event = 'rc_cancellation_event'), countIf(event = 'rc_expiration_event') from events
    where ${inWindow} and event in ('rc_cancellation_event', 'rc_expiration_event') and ${NOT_PROMO} and ${NOT_INTERNAL} group by 1 order by 2 desc limit 50`),
  hogql(`select toString(person_id), source, category, landing from (${FIRST_TOUCH})
    where person_id in (select person_id from events where ${inWindow} and ${NEW_SALE}) limit 5000`),
  hogql(`select coalesce(toString(properties.trigger), '(not sent)'),
      count(distinct if(event = 'paywall_viewed', person_id, null)), count(distinct if(event = 'pro_continue_clicked', person_id, null)),
      count(distinct if(event = 'auth_started_from_upgrade', person_id, null)),
      count(distinct if(event = 'purchase_started', person_id, null)), count(distinct if(event = 'purchase_completed', person_id, null))
    from events where ${inWindow} and ${NOT_INTERNAL}
      and event in ('paywall_viewed', 'pro_continue_clicked', 'auth_started_from_upgrade', 'purchase_started', 'purchase_completed')
    group by 1 order by 2 desc, 5 desc limit 40`),
]);

const saleRecords = sales.map(([id, person, productId, revenue, at]) => ({ id, person, product: productOf(productId), productId, revenue: Number(revenue ?? 0), at: Number(at) }));
const { matched, onlyRevenueCat, onlySite } = reconcile(
  saleRecords,
  purchases.map(([transactionId, person, product, gift, trigger, at]) => ({ transactionId, person, product, gift: Boolean(gift), trigger, at: Number(at) })),
);
const promptOf = new Map(matched.map(({ sale, purchase }) => [sale, purchase.trigger || "(not sent)"]));
const touchOf = new Map(touches.map(([person, source, category, landing]) => [person, { source, category, landing: String(landing || "").split(/[?#]/)[0] }]));

function grouped(label) {
  const groups = new Map();
  for (const sale of saleRecords) {
    const name = label(sale);
    const group = groups.get(name) ?? { sales: 0, people: new Set(), revenue: 0 };
    group.sales += 1;
    group.people.add(sale.person);
    group.revenue += sale.revenue;
    groups.set(name, group);
  }
  return [...groups].sort((a, b) => b[1].revenue - a[1].revenue).map(([name, g]) => [name, g.sales, g.people.size, usd(g.revenue)]);
}
const section = (title, headers, rows) => {
  console.log(`\n## ${title}\n`);
  if (rows.length) table(headers, rows);
  else console.log("None.");
};

const newRevenue = saleRecords.reduce((sum, sale) => sum + sale.revenue, 0);
const renewed = renewals.reduce((sum, [, , amount]) => sum + Number(amount ?? 0), 0);
console.log(`# Revenue, last ${days} days, ${new Date().toISOString().slice(0, 10)}\n`);
console.log(`New: ${usd(newRevenue)} from ${saleRecords.length} sales. Renewed: ${usd(renewed)}. Total: ${usd(newRevenue + renewed)} (USD, before refunds, fees and tax).`);
if (Date.now() - days * 864e5 < Date.parse(REVENUECAT_SINCE) + 0) console.log(`RevenueCat's events start ${REVENUECAT_SINCE}, so this window is short of ${days} days.`);
for (const [date, what] of changesWithin(days)) console.log(`- ${date}: ${what}`);
if (saleRecords.length < 30) console.log(`\n${saleRecords.length} sales is too few to compare sources or prompts: read these as a list of what happened, not as rates.`);

section("New sales by product", ["Product", "Sales", "People", "Revenue"], grouped((sale) => sale.productId));
section("By first source", ["Source", "Sales", "People", "Revenue"], grouped((sale) => touchOf.get(sale.person)?.source || "(no site visit recorded)"));
section("By first landing page", ["Page", "Sales", "People", "Revenue"], grouped((sale) => touchOf.get(sale.person)?.landing || "(no site visit recorded)"));
section("By the prompt it was bought from", ["Prompt", "Sales", "People", "Revenue"], grouped((sale) => promptOf.get(sale) ?? "(no site purchase matched)"));
section("Renewals", ["Product", "Renewals", "Revenue"], renewals.map(([product, n, amount]) => [product, n, usd(amount)]));
section("Turned off renewal, and ended", ["Product", "Turned off", "Ended"], losses);
section("Upgrade steps by prompt (people)", ["Prompt", "Saw it", "Pressed Continue", "Went to sign in", "Checkout opened", "Paid"], steps);

console.log("\n## Do the site and RevenueCat agree?\n");
const byId = matched.filter(({ how }) => how === "payment id").length;
console.log(`${matched.length} of ${saleRecords.length} RevenueCat sales matched a purchase on the site (${byId} by payment id, ${matched.length - byId} by person and time).`);
for (const sale of onlyRevenueCat) console.log(`- Only in RevenueCat: ${sale.productId}, ${day(sale.at)} UTC. The browser didn't report it (closed tab, blocked analytics).`);
for (const purchase of onlySite) console.log(`- Only on the site: ${purchase.gift ? "gift " : ""}${purchase.product}, ${day(purchase.at)} UTC. Check RevenueCat's customer page: a paid cook may be missing what they bought.`);
