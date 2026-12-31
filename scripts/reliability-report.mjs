#!/usr/bin/env node
/**
 * The reliability numbers, read-only, for the engineering check-ins and the
 * Growth Lead's Sunday digest alike (docs/reliability-monitoring.md says what
 * each one means and when to act).
 *
 *   node scripts/reliability-report.mjs          # the last 7 days against the 7 before
 *   node scripts/reliability-report.mjs 1        # the last day against the day before
 *
 * Reads PostHog read-only through scripts/posthog-query.mjs. The pricing
 * side of a release is scripts/pricing-report.mjs
 * (docs/post-release-evaluation.md says when to run which).
 */
import { NOT_INTERNAL } from "./analytics-definitions.mjs";
import { daysArg, failureRate, hogql } from "./posthog-query.mjs";

const days = daysArg();

/** Rows of [label, this window, previous window, people this window]. */
async function counts(label, where) {
  const [row] = await hogql(`
    select
      countIf(timestamp > now() - interval ${days} day),
      countIf(timestamp <= now() - interval ${days} day),
      count(distinct if(timestamp > now() - interval ${days} day, person_id, null))
    from events
    where timestamp > now() - interval ${days * 2} day and ${NOT_INTERNAL} and ${where}`);
  return [label, ...row];
}

async function breakdown(event, property) {
  return hogql(`
    select coalesce(toString(properties.${property}), '(none)') as value, count() as n, count(distinct person_id) as people
    from events
    where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and event = '${event}'
    group by value order by n desc limit 15`);
}

/** `before_ready` presses were answered, late, so they aren't failures. */
const UNANSWERED = "event = 'press_unanswered' and properties.kind in ('slipped', 'no_response')";

const window = days === 1 ? "last day" : `last ${days} days`;
console.log(`# Reliability, ${window} (vs the ${days === 1 ? "day" : `${days} days`} before), ${new Date().toISOString().slice(0, 10)}\n`);

const rows = await Promise.all([
  counts("Card downloads made", "event = 'card_download_started'"),
  counts("Card downloads failed", "event = 'card_download_failed'"),
  counts("Print presses", "event = 'print_attempt'"),
  counts("Account saves failed", "event = 'project_save_failed'"),
  counts("Books past 60% of the size limit", "event = 'project_size_warning'"),
  counts("Device backups failed", "event = 'working_draft_backup_failed'"),
  counts("Unsaved edits recovered on open", "event = 'unsaved_edits_recovered'"),
  counts("Presses that got no answer", UNANSWERED),
  counts("Errors caught by a crash screen", "event = '$exception' and properties.uncaught is null"),
  counts("Uncaught errors", "event = '$exception' and properties.uncaught is not null"),
]);
console.log("| | This window | Before | People |\n|---|---|---|---|");
for (const [label, now, before, people] of rows) console.log(`| ${label} | ${now} | ${before} | ${people} |`);

// Saves landed and failed, from book_session_performance (counted from 2026-12-14;
// before that only failures were reported, so earlier windows have no rate).
const [[saved, saveFailed]] = await hogql(`
  select sum(toInt(properties.saves)), sum(toInt(properties.saveFailures))
  from events
  where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and event = 'book_session_performance' and properties.saves is not null`);
const saveRate = failureRate(saveFailed, saved, "saves");
if (saveRate) console.log(`\nAccount save failure rate: ${saveRate}.`);

const made = rows[0][1];
const failed = rows[1][1];
const downloadRate = failureRate(failed, made, "attempts");
if (downloadRate) console.log(`\nCard download failure rate: ${downloadRate}.`);

for (const [title, event, property] of [
  ["Card download failures by reason", "card_download_failed", "reason"],
  ["Account save failures by reason", "project_save_failed", "reason"],
  ["\"Newer version found\", how it ended", "project_conflict_resolved", "answer"],
]) {
  const results = await breakdown(event, property);
  if (!results.length) continue;
  console.log(`\n## ${title}\n\n| Reason | Events | People |\n|---|---|---|`);
  for (const [value, n, people] of results) console.log(`| ${value} | ${n} | ${people} |`);
}

// "Newer version found" (app/print/state/saveActions.ts). Combined ones keep
// both versions, on their own since 2026-12-23; a chosen one throws `discarded` changes away; a conflict with
// no answer at all leaves that tab's changes only on its device.
const [[conflictPeople, answeredPeople, discarded]] = await hogql(`
  select
    count(distinct if(event = 'project_save_failed' and properties.reason = 'conflict', person_id, null)),
    count(distinct if(event = 'project_conflict_resolved', person_id, null)),
    sum(if(event = 'project_conflict_resolved', toInt(properties.discarded), 0))
  from events
  where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and event in ('project_save_failed', 'project_conflict_resolved')`);
if (conflictPeople > 0) {
  console.log(
    `\n"Newer version found": ${conflictPeople} ${conflictPeople === 1 ? "person" : "people"}, ${answeredPeople} settled (combined, or answered); ` +
      `${discarded ?? 0} changes thrown away by a chosen answer. Unsettled conflicts leave work only on that device.`,
  );
}

const sizes = await hogql(`
  select properties.recipeCount, properties.kb, properties.cookbook, timestamp
  from events
  where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and event = 'project_size_warning'
  order by toFloat(properties.kb) desc limit 10`);
if (sizes.length) {
  console.log("\n## Largest books (project_size_warning)\n\n| Recipes | KB of 1024 | Cookbook | When |\n|---|---|---|---|");
  for (const [recipes, kb, cookbook, when] of sizes) console.log(`| ${recipes} | ${kb} | ${cookbook} | ${String(when).slice(0, 10)} |`);
}

const uncaught = await hogql(`
  select substring(coalesce(
      nullIf(concat(toString(properties.$exception_list[1].type), ': ', toString(properties.$exception_list[1].value)), ': '),
      toString(properties.$exception_message), '(no message)'), 1, 120) as message,
    count() as n, count(distinct person_id) as people
  from events
  where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and event = '$exception' and properties.uncaught is not null
  group by message order by people desc, n desc limit 10`);
if (uncaught.length) {
  console.log("\n## Top uncaught errors\n\n| Message | Events | People |\n|---|---|---|");
  for (const [message, n, people] of uncaught) console.log(`| ${String(message).replace(/\|/g, "/")} | ${n} | ${people} |`);
}

// Presses on available controls that got no answer (lib/pressWatch.ts). One
// person is a lead, not a finding; the same control for several people is.
const [[visitors, pressPeople, latePresses, latePeople, lateMs]] = await hogql(`
  select count(distinct if(event = '$pageview', person_id, null)),
    count(distinct if(${UNANSWERED}, person_id, null)),
    countIf(event = 'press_unanswered' and properties.kind = 'before_ready'),
    count(distinct if(event = 'press_unanswered' and properties.kind = 'before_ready', person_id, null)),
    round(quantileIf(0.5)(toFloat(properties.waitedMs), event = 'press_unanswered' and properties.kind = 'before_ready'))
  from events
  where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and event in ('$pageview', 'press_unanswered')`);
if (pressPeople > 0) {
  const controls = await hogql(`
    select properties.control, properties.kind, properties.path,
      if(properties.$os in ('iOS', 'Android'), toString(properties.$os), 'computer') as device,
      count() as n, count(distinct person_id) as people
    from events
    where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and ${UNANSWERED}
    group by 1, 2, 3, 4 order by people desc, n desc limit 10`);
  console.log(`\n## Presses that got no answer: ${pressPeople} of ${visitors} visitors\n\n| Control | What happened | Page | Device | Events | People |\n|---|---|---|---|---|---|`);
  for (const row of controls) console.log(`| ${row.map((cell) => cell ?? "-").join(" | ")} |`);
}
if (latePresses > 0) console.log(`\nPressed before the page was ready, and answered once it was: ${latePresses} by ${latePeople} people, half within ${lateMs} ms. A wait, not a failure.`);

// Every failure event, so one added since this report was written is seen here
// and gets its row in the monitor (docs/reliability-monitoring.md).
const failures = await hogql(`
  select event, sum(n) as events, max(people) as busiest_day
  from (
    select event, toDate(timestamp) as day, count() as n, count(distinct person_id) as people
    from events
    where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and endsWith(event, '_failed')
    group by event, day
  )
  group by event order by events desc`);
if (failures.length) {
  console.log("\n## Every failure event\n\n| Event | Events | Most people in a day |\n|---|---|---|");
  for (const row of failures) console.log(`| ${row.join(" | ")} |`);
}

// Real-user page speed (PostHog $web_vitals, on from 2026-12-14), 75th
// percentile, the usual Core Web Vitals cut. Good: LCP under 2.5 s, INP under
// 200 ms, CLS under 0.1.
const vitals = await hogql(`
  select if(properties.$pathname = '/print', '/print', if(properties.$pathname = '/', '/', 'other pages')) as page,
    if(properties.$os in ('iOS', 'Android'), 'phone', 'computer') as device,
    count() as n,
    round(quantile(0.75)(toFloat(properties.$web_vitals_LCP_value))) as lcp,
    round(quantile(0.75)(toFloat(properties.$web_vitals_INP_value))) as inp,
    round(quantile(0.75)(toFloat(properties.$web_vitals_CLS_value)), 3) as cls
  from events
  where timestamp > now() - interval ${days} day and ${NOT_INTERNAL} and event = '$web_vitals'
  group by page, device order by page, device`);
if (vitals.length) {
  console.log("\n## Page speed, 75th percentile ($web_vitals)\n\n| Page | Device | Pages | LCP ms | INP ms | CLS |\n|---|---|---|---|---|---|");
  for (const [page, device, n, lcp, inp, cls] of vitals) console.log(`| ${page} | ${device} | ${n} | ${lcp ?? "-"} | ${inp ?? "-"} | ${cls ?? "-"} |`);
}
