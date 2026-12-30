#!/usr/bin/env node
/**
 * Marketing HQ's goals (G1 to G3), core metrics (M1 to M5) and returns, read-only, so
 * the Sunday run and anyone else gets the same number from the same definition
 * (docs/analytics.md). Every row is people who did the second thing out of
 * people who did the first, in the same window.
 *
 *   node scripts/growth-report.mjs                 # 28 and 90 days to now
 *   node scripts/growth-report.mjs 2026-12-28      # the same, ending then (UTC)
 */
import { bought, changesWithin, notDataCenter, NOT_INTERNAL, returnedWithin30Days } from "./analytics-definitions.mjs";
import { hogql, table } from "./posthog-query.mjs";

const until = process.argv[2] ? new Date(process.argv[2]) : new Date();
if (Number.isNaN(until.getTime())) throw new Error("The end date should look like 2026-12-28.");
const end = `fromUnixTimestamp(${Math.floor(until.getTime() / 1000)})`;
const within = (days) => `timestamp > ${end} - interval ${days} day and timestamp <= ${end}`;
/** Studio went on sale, so an opener before it could only buy a cookbook. */
const STUDIO_LAUNCH = "2026-12-12 05:00:00";

const did = (test) => `countIf(${test}) > 0`;
const PEOPLE = `
  ${did("event = '$pageview'")} as visited,
  ${did("event = 'recipe_imported'")} as imported,
  ${did("event = 'recipe_imported' and toString(properties.context) = 'cookbook'")} as filled_book,
  ${did("event in ('print_attempt', 'card_download_started')")} as printed,
  ${did("event = 'cookbook_workspace_entered'")} as opened_builder,
  ${did("event = 'purchase_started'")} as checkout,
  ${did("event = 'purchase_completed'")} as paid,
  ${did(bought("pro"))} as pro,
  ${did(bought("studio"))} as studio,
  ${did(bought("cookbook"))} as cookbook`;

/** [label, of these people, how many did it]. */
const METRICS = [
  ["G1 Importer to Pro", "imported", "pro"],
  ["G2 Builder opener to cookbook or Studio", "opened_builder", "cookbook or studio"],
  ["M1 Visitor to subscriber", "visited", "pro or studio"],
  ["M2 Importer to subscriber", "imported", "pro or studio"],
  ["M3 Card printer to subscriber", "printed and not opened_builder", "pro or studio"],
  ["M4 Builder opener who imports into a book", "opened_builder", "filled_book"],
  ["M5 Checkout completed", "checkout", "paid"],
];

async function measure(days) {
  const window = within(days);
  const people = `select person_id, ${PEOPLE} from events where ${window} and ${NOT_INTERNAL} group by person_id`;
  const [[row], [robots]] = await Promise.all([
    hogql(`select ${METRICS.map(([, of, then]) => `countIf(${of}), countIf((${of}) and (${then}))`).join(", ")} from (${people})`),
    hogql(`select count(distinct person_id) from events where ${window} and ${NOT_INTERNAL} and event = '$pageview' and ${notDataCenter(window)}`),
  ]);
  return METRICS.map(([label], i) => {
    // Robots visit and do nothing else, so only the visitor count leaves them out.
    const of = label.startsWith("M1") ? Number(robots[0]) : Number(row[i * 2]);
    const then = Number(row[i * 2 + 1]);
    return `${of ? ((100 * then) / of).toFixed(then / of < 0.01 ? 2 : 1) : "-"}% (${then}/${of})`;
  });
}

const [month, quarter, [studio], [latest], [before], reopened] = await Promise.all([
  measure(28),
  measure(90),
  hogql(`select countIf(opened), countIf(opened and bought_studio) from (
    select person_id, ${did("event = 'cookbook_workspace_entered'")} as opened, ${did(bought("studio"))} as bought_studio
    from events where timestamp > toDateTime('${STUDIO_LAUNCH}', 'UTC') and timestamp <= ${end} and ${NOT_INTERNAL} group by person_id)`),
  hogql(returnedWithin30Days(end, 60, 30)),
  hogql(returnedWithin30Days(end, 90, 60)),
  hogql(`select toString(properties.from), count(distinct person_id),
      count(distinct if(event = 'saved_work_edited', person_id, null))
    from events where ${within(28)} and event in ('saved_work_reopened', 'saved_work_edited') and ${NOT_INTERNAL} group by 1 order by 1`),
]);

console.log(`# Growth, to ${until.toISOString().slice(0, 16).replace("T", " ")} UTC\n`);
table(["", "28 days", "90 days"], METRICS.map(([label], i) => [label, month[i], quarter[i]]));
console.log(`\nG3 Studio, since it went on sale: ${studio[1]} of ${studio[0]} builder openers.`);
const share = ([of, then]) => `${of ? ((100 * then) / of).toFixed(1) : "-"}% (${then}/${of})`;
console.log("\n## Coming back\n");
console.log(`Used a recipe again on a later day, within 30 days of their first import: ${share(latest)} of people who began 30 to 60 days ago, ${share(before)} of those 60 to 90 days ago.`);
if (reopened.length) table(["Reopened earlier work, 28 days", "People", "Of them, edited a recipe"], reopened);
console.log("\nPeople are browsers: one cook on two devices is two. A subscriber bought Pro or Studio for themselves, by the site's record or RevenueCat's.");
for (const [date, what] of changesWithin(90, until.getTime())) console.log(`- ${date}: ${what}`);
