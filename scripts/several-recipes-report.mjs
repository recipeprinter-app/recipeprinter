#!/usr/bin/env node
/**
 * What the two messages for someone printing one recipe after another lead to,
 * step by step and apart from each other and from the upgrade dialogs' own
 * report (docs/post-release-evaluation.md, "Printing one at a time").
 * Read-only.
 *
 *   node scripts/several-recipes-report.mjs
 */
import { NOT_INTERNAL } from "./analytics-definitions.mjs";
import { hogql, table } from "./posthog-query.mjs";
import { CONVERSION_DAYS, rate, severalRecipesFunnel } from "./upgrade-funnel.mjs";

const FIELDS = ["trigger", "title", "gift", "endedBy"];
const EVENTS = ["several_recipes_line_shown", "paywall_viewed", "paywall_free_way_taken", "pro_continue_clicked", "purchase_started", "purchase_completed", "print_attempt", "card_download_started"];
const SHOWN = "(event = 'several_recipes_line_shown' or (event = 'paywall_viewed' and properties.title = 'print_the_rest'))";

const rows = await hogql(`
  select toString(person_id), toUnixTimestamp(timestamp), event, ${FIELDS.map((f) => `toString(properties.${f})`).join(", ")}
  from events
  where timestamp >= '2026-12-30' and event in (${EVENTS.map((e) => `'${e}'`).join(", ")}) and ${NOT_INTERNAL}
    and person_id in (select person_id from events where timestamp >= '2026-12-30' and ${SHOWN})
  order by timestamp limit 50000`);
const events = rows.map(([person, t, event, ...values]) => {
  const read = Object.fromEntries(FIELDS.map((field, i) => [field, values[i] ?? undefined]));
  return { person, t, event, ...read, gift: Boolean(read.gift) && read.gift !== "false" };
});

const result = severalRecipesFunnel(events, { now: Date.now() / 1000 });
console.log(`# Printing one recipe after another, ${new Date().toISOString().slice(0, 10)}\n`);
console.log(`People, over the ${CONVERSION_DAYS} days after each first saw the message; newer people aren't counted yet.`);
console.log("Every step belongs to that message alone: a sale from another door isn't in its row.\n");
table(
  ["Message", "Saw it", "Opened the offer", "Took the free way", "Continue", "Checkout", "Bought", "Printed after", "Neither printed nor bought"],
  [["The line in Change recipe", result.change_recipe], ["Add more, titled for them", result.add_more_recipes]].map(([name, r]) => [
    name, r.shown, rate(r.opened, r.shown), r.freeWay, r.continued, r.checkout, rate(r.paid, r.shown), rate(r.made, r.shown), r.gone,
  ]),
);
console.log("\nUnder 30 people it's a list, not a rate. Read the ranges, every step and the recordings together; no number of sales settles it alone.");
