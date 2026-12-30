#!/usr/bin/env node
/**
 * Whether the one-screen cookbook welcome gets more people to add a first
 * recipe and buy Studio than the tour before it, read-only
 * (docs/post-release-evaluation.md, "The one-screen cookbook welcome").
 *
 *   node scripts/cookbook-welcome-report.mjs
 */
import { NOT_INTERNAL } from "./analytics-definitions.mjs";
import { hogql, table } from "./posthog-query.mjs";
import { RECIPE_DAYS, STUDIO_DAYS, welcomeFunnel } from "./cookbook-welcome-funnel.mjs";
import { rate } from "./upgrade-funnel.mjs";

/** Studio's launch: the tour is read only on the prices and plans of today. */
const START = "2026-12-12 05:00:00";
const ENOUGH = 30;
const EVENTS = [
  "cookbook_welcome_shown", "cookbook_welcome_add_pressed", "cookbook_onboarding_dismissed", "recipe_imported",
  "purchase_started", "purchase_completed", "rc_initial_purchase_event",
];

const rows = await hogql(`
  select toString(person_id), toUnixTimestamp(timestamp), event, toString(properties.version), toString(properties.recipeCount),
    toString(properties.via), toString(properties.product), toString(properties.product_id), toString(properties.gift)
  from events
  where event in (${EVENTS.map((e) => `'${e}'`).join(", ")}) and ${NOT_INTERNAL}
    and (timestamp >= toDateTime('${START}', 'UTC') or event = 'recipe_imported')
    and person_id in (select person_id from events where timestamp >= toDateTime('${START}', 'UTC') and event = 'cookbook_welcome_shown')
  order by timestamp limit 50000`);
if (rows.length === 50000) throw new Error("More than 50,000 events: read it in shorter steps.");

const events = rows.map(([person, t, event, version, recipeCount, via, product, productId, gift]) => ({
  person, t, event, version, recipeCount, via, product, productId, gift: Boolean(gift) && gift !== "false",
}));
const result = welcomeFunnel(events, { now: Date.now() / 1000 });
const versions = [["Tour (from Studio's launch)", result.tour], ["One screen", result.one_screen]];

console.log(`# New cookbooks by welcome, ${new Date().toISOString().slice(0, 10)}\n`);
console.log("People who opened an empty cookbook and had never imported a recipe. Each rate has the range it could really be.\n");
console.log("## First recipe and Studio\n");
table(
  ["Welcome", "Opened one", `Recipe within ${RECIPE_DAYS} day`, "of", `Studio checkout within ${STUDIO_DAYS} days`, "Bought Studio", "of"],
  versions.map(([name, r]) => [name, r.opened, rate(r.addedRecipe, r.recipePeople), r.recipePeople, rate(r.checkout, r.studioPeople), rate(r.studio, r.studioPeople), r.studioPeople]),
);
console.log("\n## What they pressed on the one screen\n");
const now = result.one_screen;
table(["Start adding recipes", "Look around first", "Closed it"], [[rate(now.addPressed, now.opened), rate(now.lookedAround, now.opened), rate(now.closed, now.opened)]]);
if (now.recipePeople < ENOUGH) console.log(`\nToo early to judge: ${now.recipePeople} of the ${ENOUGH} people it takes have had their day.`);
