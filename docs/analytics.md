# Analytics

What we record, what each number means, and what a new feature owes. PostHog is what people did;
RevenueCat is what they paid. If a report and this page disagree, the report is wrong.

| Question | Run | Read-only |
|---|---|---|
| What earned money, and where did those buyers come from? | `node scripts/revenue-report.mjs 28` | yes |
| Which sources and landing pages bring people who use it and pay? | `node scripts/acquisition-report.mjs 28` ([how to read search](seo-experiments.md#measuring-search)) | yes |
| How are the goals and core rates doing? | `node scripts/growth-report.mjs` | yes |
| Which prompts and plans work? | `node scripts/pricing-report.mjs 28` | yes |
| Is the product working? | `node scripts/reliability-report.mjs 7` | yes |
| Is the tracking itself working? | `recipeprinter-monitor`, daily; red emails Amelia | yes |

PostHog's "RecipePrinter Custom Dashboard" is for a glance. Its "Recipe Users" are people who STARTED
an import, so they run above importers here. Its 7-day and 30-day return rates use the definition below,
for people who began in the four weeks to each date and have had all their days. Until 2026-12-30 they
were the share of a period's importers who weren't new in it, which falls when more new people arrive.

The scripts read PostHog's query API and never load the site. Never open the live site in an automated
browser to check tracking: it creates people and events. Check the live JavaScript with curl.

## Definitions

The filters and joins are code, in `scripts/analytics-definitions.mjs`. Reports import them.

- **Person:** one browser until sign-in, then one account. The same cook signed out on two devices is
  two people, so rates are floors.
- **Us:** left out of everything: `?internal` sessions, people marked internal, and cohort 428910.
- **Visitor:** a person with a `$pageview`. Leaves out people seen in a data-center town who never
  used anything, which are link checkers and crawlers. Only visitor counts need this.
- **Importer:** `recipe_imported`. **Printer:** `print_attempt` or `card_download_started`. Printing
  from the browser's own menu isn't seen. **Builder opener:** `cookbook_workspace_entered`.
- **Subscriber:** bought Pro or Studio for themselves, by the site's `purchase_completed` or
  RevenueCat's event. Gifts and `rc_promo` grants aren't sales.
- **Return rate:** of people whose first import was 30 to 60 days ago, those who imported, printed,
  downloaded or edited a recipe on a later day within 30 days of it. Some browsers clear a site's
  storage within days, and a cook who comes back as a new person isn't counted, so it's a floor.
- **Reopened work:** `saved_work_reopened`, work last stored on an earlier day on the print page
  again, from the account or still in the browser. What they did next is that person's events after it.
- **Revenue:** RevenueCat's, in USD, before refunds, fees and tax. `rc_initial_purchase_event` and
  `rc_non_subscription_purchase_event` are new; `rc_renewal_event` is renewal.
- **First source:** who first sent that browser. It isn't proof of what made them buy.
- **Prompt:** `trigger`, the id of what opened the upgrade.

## Reading them

- Show counts beside every rate. Under 30 people who could have done it, it's a list, not a rate.
- Before and after a release is a correlation. Say what else changed: season, traffic, other releases.
- Check the table below first. A comparison across one of these dates isn't like for like.

| Date | What changed |
|---|---|
| 2026-10-09 to 10-12 | `print_attempt` replaces the older print events |
| 2026-10-26 | Imports into a cookbook are labelled (`context`) |
| 2026-11-05 | The import limit starts |
| 2026-11-24 to 11-30 | Black Friday prices |
| 2026-12-06 | RevenueCat's events start. Earlier sales are only the site's, with no amount |
| 2026-12-12 | Studio replaces the one-time cookbook for new books; plans open on Monthly |
| 2026-12-20 | Import packs; Pro, Studio and pack purchases carry `trigger` |
| 2026-12-24, 12-29 | Upgrade dialogs redesigned |
| 2026-12-24 | `printed_one_at_a_time` stopped matching what Add more said: everyone saw "Add more recipes" |
| 2026-12-27 | Imports start on their own, so submitted and started mean different things |
| 2026-12-29 | Password sign-up changes the sign-in events |
| 2026-12-30 | Every upgrade event carries `trigger`, sign-in included. Continue in Settings stops counting twice. A person's own first source is right for people first saved from here on; for anyone earlier, read it from their events |
| 2026-12-30 | Pressing the photo button with no photo opens the picker (`photo_picker`) and no longer fails an import (`no_files`), so photo failures drop without photo reading getting better |
| 2026-12-30 | Scale is free, so customization paywalls drop by the people who only changed it |
| 2026-12-30 | A failed import carries its start's `importId` and `context`. Before, match them by person and time |
| 2026-12-30 | `saved_work_reopened` and `saved_work_edited` start |
| 2026-12-30 | "Not upgrading today?" is gone, and `pro_decline_asked` and `pro_decline_answered` with it. New Pro and Studio members are asked what almost stopped them instead; their answers are with the feedback in Firestore |
| 2026-12-31 | `book_session_performance` says whether the page was left unsaved (`endedUnsaved`) and how many first saves are waiting (`waitingSaves`), and `project_save_failed` can say `other_account`. Before, a failure that landed later and one that never did look the same |
| 2026-12-31 | Add more is titled for people printing one at a time again (`title: "print_the_rest"`), and Change recipe's line starts (`several_recipes_line_shown`, trigger `change_recipe`). `pro_feature_used` after a sale from Add more says `batch_print`; before, `theme` |
| 2026-12-31 | `press_unanswered` leaves out expected behaviour (a finger stopping a scroll, a file window, a control acting on the way down), counts a control once a page and names it by the app's own class. Don't read 12-30's events against later ones |
| 2026-12-31 | `press_unanswered` watches a page's editable words by their own class, not the page (`recipe-page-slide`), and not a field already open. Between PR 799 and this change, presses on a page's words weren't watched at all, so a quiet spell there means nothing. On touch screens it no longer counts a control that acts on the way down (a text size, a chapter's title) as lost |
| 2027-01-01 | `saved_work_card_shown`, `saved_work_card_pressed` and `saved_recipes_used` start |
| 2027-01-02 | Side by side and Stacked are free, so customization paywalls drop by the people who only changed the layout. `print_attempt` and `card_download_started` say the `layout` picked |

Add a row in the PR that changes what an event means, when it fires or who sees the thing it counts,
and add it to `DEFINITION_CHANGES` when a report compares across it.

## Rules

**Identity.** Signing in calls `identifyUser` with the Firebase uid, the same id RevenueCat uses, so
sales join the browser's history. Signing out resets it. Never identify by email.

**Attribution.** The first touch is saved once per browser and goes on every event (`first_*`). It is
never worked out again from the current page.

**The upgrade journey.** One `trigger` runs from `paywall_viewed` through `pro_continue_clicked`,
`auth_started_from_upgrade` and `purchase_started` to `purchase_completed`, and is remembered across
the sign-in redirect. It is an id, never the words on screen. The dialog counts its own press.
`purchase_completed` also carries the payment's `transactionId`, which RevenueCat's event has as
`transaction_id`.

**Privacy.** Recordings and recipe addresses are how we find and fix what customers hit, so they
stay ([privacy page](../app/privacy/page.tsx)). What doesn't belong in PostHog: emails, names,
passwords, payment details, and a whole print deck in an address (`lib/printLinkAddress.ts`). The
PostHog transformation "Blank customer email and name on RevenueCat events" keeps those two off
sales events and must stay on. Recordings are kept 30 days. Free text in an event is a reason code
or a trimmed error, never what a cook typed, except the answer they give when we ask why they are
cancelling. PostHog keeps the IP address on each event, and the privacy page says so. Automatic
click tracking stays off (Amelia, 2026-12-30). A change that would record less of what customers see
needs Amelia first; so does one that records more about who they are.

## What every change owes

Part of building it, like its tests: a PR that adds or changes something a cook does, buys or can fail
at isn't finished until these are answered. "Nothing to record" is a fine answer; say it.

1. **Question.** Say in the PR what the event answers. If nobody would act on it, don't add it.
2. **Event.** Declare it in `EventProps` with when it fires. Send it once per thing that happened, on
   the result rather than the press where the two differ. Prefer a fixed list of values to free text.
3. **Attribution.** Anything that sells uses the existing upgrade events and its own `trigger`.
4. **Debugging.** A step that can fail sends its own failure, with a reason and the id of the attempt it
   belongs to (imports: `importId`), so a customer's report can be traced without asking them.
5. **Privacy.** Send no name, email or typed text. If it records something the
   [privacy page](../app/privacy/page.tsx) doesn't describe, or sends data to a new service
   (`SUBPROCESSORS` in `lib/legal.ts`), change the page in the same PR, with Amelia's approval.
6. **Test** that it fires once, with the right properties. A fix to tracking gets a test like any fix.
7. **Comparisons.** If an existing number will move, add the date to the table above and to
   `DEFINITION_CHANGES`. A new report imports its definitions.
8. **When a feature goes,** remove its event, or mark it "No longer sent" if a report still reads it.

What holds this without anyone remembering:

| If a change | This fails |
|---|---|
| adds an event with no description, a failure with no reason, or a free-text field nobody reviewed | `lib/analyticsRules.test.ts` |
| turns on automatic click tracking, or changes what recordings hide | `lib/analyticsRules.test.ts` |
| sends to PostHog around `lib/analytics.ts` | `lib/analyticsRules.test.ts` |
| turns on PostHog's feature flags, whose request carries a visitor's first address past our filter | `lib/analyticsPrintLink.test.ts` |
| stops PostHog's heatmaps showing the site, or lets another site frame it | `lib/siteHeaders.test.ts` |
| declares an event nothing sends | `lib/analyticsEvents.test.ts` |
| sells without a `trigger`, or loses it on the way to payment | the event types, `lib/upgradeJourney.test.ts` |
| loses the first source at sign-in, or mixes two people | `lib/analyticsFirstTouch.test.ts`, `lib/analyticsIdentity.test.ts` |
| puts a print deck in an address | `lib/analyticsPrintLink.test.ts` |
| gives a report its own definitions, or dates that differ from this page | `scripts/analytics-definitions.test.mjs`, `lib/analyticsRules.test.ts` |
| stops events arriving, or lets sales and RevenueCat disagree, or emails in | the monitor's daily tracking check |

The rest is judgment, for whoever writes and reviews the PR: whether the question is worth asking,
whether the event fires at the right moment, and whether the privacy page still tells the truth.
