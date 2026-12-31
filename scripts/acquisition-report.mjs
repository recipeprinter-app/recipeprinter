#!/usr/bin/env node
/**
 * Which sources and landing pages bring people who use RecipePrinter and pay
 * for it, read-only. Clicks and positions are Search Console's; this is what
 * the visitors did next, so a page is judged on both (docs/seo-experiments.md,
 * "Measuring search").
 *
 *   node scripts/acquisition-report.mjs        # 28 days, beside the 28 before
 *   node scripts/acquisition-report.mjs 90     # 90 days
 */
import { bought, changesWithin, FIRST_TOUCH, notDataCenter, NOT_INTERNAL } from "./analytics-definitions.mjs";
import { daysArg, hogql, table } from "./posthog-query.mjs";

const days = daysArg(process.argv[2] ?? "28");
const did = (test) => `countIf(${test}) > 0`;

/** One row a person who opened a page in the window, with what they did in it. */
function people(from, to) {
  const window = `timestamp > now() - interval ${from} day and timestamp <= now() - interval ${to} day`;
  return `(select person_id, ${did("event = '$pageview'")} as visited,
      ${did("event = 'recipe_imported'")} as imported,
      ${did("event in ('print_attempt', 'card_download_started')")} as printed,
      ${did("event = 'cookbook_workspace_entered'")} as opened_builder,
      ${did(bought("pro"))} as pro, ${did(bought("studio"))} as studio
    from events where ${window} and ${NOT_INTERNAL} and ${notDataCenter(window)}
    group by person_id having visited)`;
}

const DID = "count(), countIf(imported), countIf(printed), countIf(opened_builder), countIf(pro), countIf(studio)";
const HEADERS = ["Visitors", "Imported", "Printed", "Opened the builder", "Bought Pro", "Bought Studio"];
/** The first page without its query, so one page's campaigns are one row. */
const PAGE = "splitByChar('?', coalesce(first.landing, ''))[1]";

const by = (key, from, to, limit = 100) =>
  hogql(`select ${key} as k, ${DID} from ${people(from, to)} as p
    left join (${FIRST_TOUCH}) as first on first.person_id = p.person_id
    group by k order by count() desc limit ${limit}`);

const [sources, before, pages, marked] = await Promise.all([
  by("coalesce(first.source, 'Not recorded')", days, 0, 15),
  days <= 45 ? by("coalesce(first.source, 'Not recorded')", days * 2, days) : [],
  by(PAGE, days, 0, 40),
  hogql(`select count(distinct person_id) from events where timestamp > now() - interval ${days} day and event = '$pageview'
    and ${NOT_INTERNAL} and match(toString(properties.$current_url), '[?&](googsrc=ai|shem=aim)')`),
]);

const share = (then, of) => (Number(of) >= 30 ? ` (${((100 * then) / of).toFixed(0)}%)` : "");
const row = ([key, visitors, ...rest]) => [key || "Not recorded", visitors, ...rest.map((n) => `${n}${share(n, visitors)}`)];

console.log(`# Where people come from, last ${days} days\n`);
const earlier = new Map(before.map(([source, visitors]) => [source, visitors]));
table(
  ["First source", ...HEADERS, ...(before.length ? [`Visitors, ${days} days before`] : [])],
  sources.map((r) => [...row(r), ...(before.length ? [earlier.get(r[0]) ?? 0] : [])]),
);
console.log("\n## First page\n");
table(["First page", ...HEADERS], pages.map(row));
console.log(`\nGoogle's AI answers count as Google Search here: Google marks only a few of those clicks (${marked[0][0]} people in this window). Search Console, Performance, Generative AI features has the real number. Record total, AI and the rest every week (docs/seo-experiments.md, "Measuring search").`);
console.log("People are browsers, the first source is who first sent them (not proof of what made them buy), and a rate shows only from 30 visitors.");
for (const [date, what] of changesWithin(before.length ? days * 2 : days)) console.log(`- ${date}: ${what}`);
