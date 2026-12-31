# RecipePrinter

All user-facing copy follows [docs/voice.md](docs/voice.md).
UI follows [docs/design-system.md](docs/design-system.md): layouts, dialogs, spacing, tap areas,
accessibility (`e2e/accessibility.spec.ts`: everything a mouse can do, the keyboard can too), selecting
several recipes, and what a long book needs: try workspace changes with 40 recipes. Colour is [docs/color-roles.md](docs/color-roles.md).
Read [docs/product-principles.md](docs/product-principles.md) before changing a main button, a landing
page, an error message, an upgrade prompt, a plan or what a plan includes. "Selling" there is the
rulebook for anything paid (when to offer, free ways, prices shown, what plans unlock, what to
record) and lists the tests that hold it: `lib/sellingRules.test.tsx`, `lib/access/planPromises.test.ts`
and `accessContract.test.ts` stay true.
**Never silently discard or alter what a recipe says**, importing, editing, formatting, printing or
exporting: read it another way, move it to another face, or tell the cook what was left out. The rule,
and the tests that hold it, are in the same file.

A change to what's free, a price, a button, an import source or a cookbook format also changes the
marketing pages: run [docs/marketing-accuracy.md](docs/marketing-accuracy.md) in the same PR.

Search: a public page gets its metadata from `pageMetadata` (`lib/seo.ts`) and a row in
[docs/seo-page-jobs.md](docs/seo-page-jobs.md), so one page owns each search. A title or description
changes only as a logged test, and results are read as "Measuring search" says, both in
[docs/seo-experiments.md](docs/seo-experiments.md). `lib/searchSignals.test.tsx` holds what a machine
can check. Traffic, buyer and outreach figures stay out of this repo: it's public.

## Sessions stay off production

Imports, AI calls, evaluations and tests run against staging (`recipeprinter-staging`,
staging.recipeprinter.com). A hook refuses production secrets and production import endpoints in
every session, and asks Amelia before a sanctioned production command or a visit to
recipeprinter.com ([docs/production-guard.md](docs/production-guard.md)). If it refuses you, use
staging or ask Amelia to run the production step herself. Never route around it. On 2026-12-13 a
session's production replays ran the OpenAI credits out and broke customers' imports.

## The parser lives in CookPilot

There is one recipe parser and it is not in this repo. `app/api/parse/route.ts` asks CookPilot for
every reading of a page:

- `COOKPILOT_RECIPE_PARSER_URL` → CookPilot fetches *and* parses the URL.
- `COOKPILOT_SUPPLIED_HTML_PARSER_URL` → we fetch, CookPilot parses what we hand it.

The second exists because our fetch leaves from Vercel, and a site that refuses Google Cloud will
often serve us — that fetch is the one thing this route genuinely has that CookPilot does not. The
*reading* was never ours to do. Until 2026-09-11 this route carried its own JSON-LD-only extraction
(`lib/schemaRecipe.ts`) and its own copy of the wall classifier (`lib/server/botWall.ts`), both now
deleted. They had silently drifted apart from CookPilot's: ours could read `application/json`
framework payloads that CookPilot could not, and CookPilot's had a 402 rule ours never got — so each
side was failing pages the other would have imported. Both capabilities now live in the shared parser.

**Do not add a parser here.** If a page fails to import, fix it in CookPilot's
`functions/src/recipe/`, where the parity corpus covers it, and redeploy those functions. A fix made
in this repo only helps this repo, and only until it drifts.

## Tests: every fix gets one; everything else when it earns its place

There is no QA tester. A test is the only thing that stops a fixed bug coming back, and most past
fixes shipped without one, so the same breakage (blank cookbook pages, clipped cards, one field
clearing another) kept returning in new combinations.

**Fixes always get a test** (the rules below). **Everything else gets tests where engineering
judgment says they're needed** (Amelia, 2026-12-07: the testing policy must never stand in the way of
good engineering). Write them without asking whenever a change:

- touches customer data, storage formats or migrations (anything persisted in Firestore,
  localStorage or sessionStorage): test both the old and new form, and that old data still reads;
- touches purchases, entitlements, plan checks or what a customer can do: test every combination of
  what they own, and that the browser and server agree;
- restructures risky code (the print page's state, saves, identity, rendering): pin today's
  behaviour with characterization tests *first*, then refactor against them;
- adds a state machine, a pure rule or a parser: test each transition or rule.

Leave out tests that add nothing: no assertions on exact copy wording (test *which* message
appears, not its words), no snapshot dumps, no tests for pure visual taste or one-line glue, no
browser test for something a unit test already covers, and nothing that only restates the code.

**It's a fix if behaviour was wrong, whatever it's called.** Amelia rarely says "bug". Treat it as
one when she says something is wrong, off, broken, weird, missing, stuck, cut off, in the wrong place,
"doesn't work", "used to work", "why does it…", "it's doing X again"; when she sends a screenshot
or recording of the app misbehaving; when a customer report, PostHog error, monitor failure or red CI
run points at app behaviour; or when you find the defect yourself mid-task. A change of mind about
how something *should* look or read (copy, spacing taste, a new feature) is not a fix. A bug you
notice inside a feature you are building right now is not a fix either: it never shipped (it may
still deserve a test under the rules above).

For every fix:

1. **One test, at one layer.** The cheapest layer that can actually fail: a unit test in `lib/` for
   logic; a jsdom `renderHook` / component test for React state; Playwright (`e2e/`) only for what
   needs a real browser (navigation, reloads, sign-in, real layout, printing). Not the same bug at
   two layers. Never live imports (they bill Scrapfly and OpenAI) and never production.
2. **Write it first and watch it fail** against the current code, for the reason reported. A test
   that passes before the fix proves nothing.
3. **Cover the rule, not just the reported case**, inside that one test: if one theme clipped, loop
   over the themes in the same test rather than adding one per theme.
4. **Fix, then watch it pass**, and run `npm run verify`.
5. **Say which test you added** in your reply and the commit message.

If a test genuinely can't be written (a real-iOS-only quirk, Safari's native print dialog, a
third-party checkout page), say so plainly in the reply and name the manual check that covers it.
Never skip the test silently.

Within a fix, don't add tests for the parts of the commit that weren't the fix.

## A press always lands

One press on an available control works, or says why not, whatever else the page
is doing. The rules are in [docs/design-system.md](docs/design-system.md) ("A press
always lands"); `e2e/press-lands.spec.ts` and `e2e/early-press.spec.ts` check them, and
`e2e/android` in real Android Chrome ([docs/android-testing.md](docs/android-testing.md)).

- "The button does nothing" is almost never that button. First find out whether
  the press reached its handler: if not, something moved, covered it or hadn't
  loaded; if so, something undid the result. Fix the shared piece.
- Menus use `useMenuDismiss` with `trigger`; dialogs opened by a press load with
  `retryChunkLoad` and `loading: OpeningStatus`; the deck moves only through
  `useDeckScroller`. No new `scroll` or `resize` listener that closes something.
- A remembered press (`lib/earlyPress.ts`) is never made late, twice or on something that
  changed. When in doubt, cancel it.
- A press made on purpose to stop a coasting page isn't lost. Don't add a workaround for it.
- After a release, the daily monitor reads `press_unanswered` by itself; when it goes red, run
  `node scripts/reliability-report.mjs 1` for the control and page.
- Don't make a test pass by waiting for the page to settle, retrying a press or
  using `force` or `element.click()`. Customers can't do any of those.

### Recipe and print quality checks: extend these, don't start new ones

| What could go wrong | The check |
|---|---|
| A recipe reads with a wrong or missing amount or step | CookPilot `functions/src/__tests__/recipeExactness.test.ts` (line for line) and its parity corpus |
| Our own reading before the parser (Paprika, PDF text) | `lib/paprikaImport.test.ts`, `lib/pdfText.test.ts` |
| Text off a card's foot or sides, any theme | `e2e/print-overflow.spec.ts`; the full sweep is the Layout workflow |
| Paper differs from the preview | `e2e/print-matches-preview.spec.ts` |
| A book's contents, page numbers or lines | `e2e/export.spec.ts` |
| One edit redrawing a whole large book | `e2e/large-book.spec.ts`, counted rather than timed, on every release |
| Speed and memory with a large book, measured | `e2e/perf.spec.ts` (`E2E_PERF=1`), against `docs/perf-baseline-2026-12` |

The worst defect is a wrong amount that looks right. A Pro theme in `/print`'s address turns back into
Document once the purchase check answers, so a test of a theme picks it (`showTheme`) or draws it on
`/export`. When measuring pages locally, leave
`E2E_UNOPTIMIZED_IMAGES` unset, or photos download at full size and look like a problem that
production doesn't have.

## Speed is measured, not guessed

What counts is how long a cook waits, on a phone, with a real book. Measure before and after with the
same build and data (`e2e/perf.spec.ts`, a production build at phone speed), and say both numbers in the
PR. Three things hold it: the page weight budgets in CI (`scripts/bundle-budget.mjs`), the large-book
limits (`e2e/large-book.spec.ts`), and the daily monitor's read of real page loads. Raise a limit only for
something a cook can see. Never buy speed with a photo missing, a control that isn't ready, or work that
might not be saved, and don't optimize what nobody waits for.

## Changes to stored data ship readers first

Code rolls back with a revert; data a release has already written does not. So any change to what is
persisted (Firestore documents, rules, localStorage or sessionStorage keys and shapes):

1. **Readers before writers.** First ship a release that can read both the old and the new form
   and still writes the old one; let it soak (tabs stay open on old releases for days). Only then
   ship the release that writes the new form. Reverting the writer then leaves every document
   readable.
2. **Existing customer data is never rewritten in place** as part of a format change. New forms
   apply to new or growing data; a migration of existing documents needs its own plan, a dry run
   against a production count, and Amelia's go-ahead.
3. **Every such PR states its rollback for data**: what documents the new code writes, and what
   happens to them if the release is reverted.
4. Purchases and entitlements are never deleted or downgraded by a code change. Rules and CookPilot
   functions deploys need Amelia's go-ahead.

A new field on a recipe, chapter or cover, or a new book setting, has to survive every save, reopen,
linked copy and download. The type check stops until it is in the tests that prove it
(`lib/recipeFieldsKept.test.ts`, `lib/projectContentFromMeta.test.ts`, `lib/server/cardExport.test.ts`).

## Work is never lost to a failure

Read [docs/keeping-work-safe.md](docs/keeping-work-safe.md) before changing how work is opened, saved,
filed, deleted or uploaded, or what happens when a service fails. In short: new work never takes an
open project's id; a failed read is never "not there"; the only copy is never dropped or filed over; a
delete checks the version it read; a save that may pass is retried and can be found until it lands;
every wait ends in a next step; work belongs to the account it was open under, and nothing kept in the
browser is ever shown, opened or saved for another; signing out saves and leaves the open project on
screen, and only another account signing in closes it; the same action arriving twice ends as one.

These are requirements, not advice (Amelia, 2026-12-30). A feature that stores, sends or deletes
anything of a cook's ships with tests for the failures it can meet: refused, never answered, sent twice,
reloaded midway, another tab, another account. A new browser key says in its module whose it is and
what clears it at sign-out. `lib/keepingWorkSafe.test.ts` fails when code goes around the shared path (fix the
change, not the test), and when a module starts keeping something in the browser or writing to the server:
add it to the list there once you've decided whose it is and covered its failures.

## Who may do what is checked where it can't be skipped

Security review, 2026-12-31. The browser's locks are labels: a request made by hand never meets them.
Each rule below has a test that lists every case and fails when a new one isn't in it. Add the row and
say why; don't loosen the test.

| When you add | It needs | Held by |
|---|---|---|
| A path in `firestore.rules` or `storage.rules` | A row saying who may read, list, create, change and delete it, tried as owner, stranger, anonymous and signed out | `rules-tests/accessMatrix.rules.test.ts` |
| A route or method in `app/api` | A row: other sites, account, limit, unreadable body. The account comes from the verified token, never the body | `lib/server/apiRouteGuards.test.ts` |
| A server request to an address a person or page gave | `fetchPublicUrl` (`lib/server/publicFetch.ts`), which checks the address it connects to on every redirect | `lib/server/publicFetch.test.ts` |
| Something paid for that a server makes | Refusal for each kind of account, asked of the route. "Couldn't look" is 503, never "no" and never yes | `lib/server/paidExports.test.ts` |
| A link whose code is worth something (a gift, an invite) | A route that moves the code into a cookie and lands on an address without it. PostHog and the ad tags keep every address they see | `lib/giftLink.test.ts`; `app/redeem/[code]/route.ts` is the pattern |
| A header, or a third-party setting that sends an address | The frame rule kept (our pages and PostHog only), and nothing sent past `before_send` | `lib/siteHeaders.test.ts`, `lib/analyticsPrintLink.test.ts` |

CookPilot holds the same for purchases, refunds, page and photo fetches, and call limits (its CLAUDE.md).

## The print page is a composition root, not a home for features

`app/print/page.tsx` grew from 5,400 to 9,600 lines in three months because every feature's state
landed in it. [docs/print-architecture.md](docs/print-architecture.md) defines where things go
instead: pure domain in `lib/book`, `lib/access`, `lib/render`; one owner per piece of state in
`app/print/state/`; UI in `app/print/features/<feature>/`. The decomposition is finished (audit
closed 2026-12-10). The last step, saves reading `lib/book/identity.ts`, is Release 5 (PR 501).

- **New state, effects and behaviour go in their owner, never the page.** If the owner doesn't
  exist yet, create it as the architecture doc describes, or put the new code in a hook or module of
  its own beside the page; don't add a `useState` or `useEffect` to the page.
- **A dialog or panel a press opens is mounted with `loadOnDemand`** (`lib/loadOnDemand.tsx`), never
  imported plainly: it stays out of `/print`'s first load and the press still lands at once.
  `app/print/firstLoad.test.ts` fails otherwise. CI warns when a page has under 5 kB left; make room
  then, as its own change, with `npm run audit:bundle-sources`, not by trimming whatever PR trips the
  ceiling ("What /print loads up front" in the architecture doc).
- **No new architecture work.** Don't propose further extraction, store rewrites or bundle targets
  for their own sake. The known leftovers (several writers of save status, raw settings setters,
  auth and access not being stores) are tidied only inside work that already has to change them.
- `npm run audit:print-architecture` (part of verify and CI) fails if the page, `PrintDeck` or
  `PageRail` grow, or a layer imports what it mustn't. Budgets only go down: a PR that moves state out
  lowers them in the same commit.

## Print runs on recorded browser behaviour, not guesses

The Print button (`lib/printAttempt.ts`) has one rule for every browser, and every part of it is
there because a recording of a real browser needs it (`lib/printRecordings.ts`). Before October
2026 it was 46 patches in five weeks, each a guess about one browser's print events, and the guesses
kept being wrong.

- **Never reason about how a browser prints; record it.** Serve a probe page that logs `print()`'s
  return time and `beforeprint`/`afterprint`/`blur`/`focus` without network calls mid-print, press
  Print, read the log. Add the result to `lib/printRecordings.ts` with where it came from.
- **Where to record:** iPhone Safari in the iOS Simulator; iPhone app print bridges (Firefox,
  Chrome, DuckDuckGo, Brave, the Google app's broken one) with `tools/ios-print-harness/run.sh`;
  Android Chrome, Samsung Internet and Firefox on the Pixel emulator (AVD `rp-pixel`, on
  Amelia's Mac since 2026-12-30, [docs/android-testing.md](docs/android-testing.md)); Mac Safari and Chrome by asking Amelia to run the probe.
  Closed-source app browsers only on a real phone, via `/print-check`.
- **A Print change ships only when** `lib/printAttempt.test.ts` passes (it replays every recording)
  and the change has been pressed on the real `/print` page in the simulator and emulator. Load a
  deck with a hand-off link (`/print?handoff=1#rp=…`, see `lib/printHandoff.ts`), never by
  importing (imports bill Scrapfly and OpenAI).
- **A rule no recording needs gets deleted, not kept "just in case".** If a new rule is needed,
  the recording that needs it goes in first and fails without it.
- One `print_attempt` event per press is the only print telemetry. It must never change what the
  button does.

## Environments

Development, staging and production each have their own backend ([docs/environments.md](docs/environments.md)).
The environment comes from `VERCEL_ENV` (previews are staging) and `lib/environmentGuard.mjs`
refuses any other pairing on every build and `next dev` start; CookPilot's RecipePrinter functions
refuse production configuration outside production. Never add a way around either.

- `npm run dev` runs on local emulators and the CookPilot stand-in; `npm run dev:staging` on the
  staging project. Nothing local ever points at production. The main checkout's `.env.local` still
  holds production values until Amelia switches it (checklist row 31): never build or run the app from
  it, and use a worktree with its own `npm ci`.
- Test on a preview or `staging.recipeprinter.com`, never on production.
- Rules and indexes: `scripts/deploy-backend-config.sh staging`, then `production`. Functions:
  CookPilot `scripts/deploy-staging.sh`, then production. Then `node scripts/env-drift-check.mjs`.
- Scripts that change data need `--production` to write to production.

## Open work lives in one list

[docs/engineering-roadmap.md](docs/engineering-roadmap.md), "Closeout checklist", is the one list of
open engineering work. Every row has an owner and a "done when". Add new findings there, update a
row's status in place with its commit or PR, and don't start a parallel list or a new audit. The
December closeout review ([docs/closeout-review-2026-12.md](docs/closeout-review-2026-12.md)) is the
baseline that later measurements compare against.

## Releasing

- **Every change ships as a PR against `claude/wizardly-brahmagupta-w9htl1`** (production's branch),
  from a fresh branch in its own worktree. Work branches get no Vercel preview (see Deployment).
  Never commit straight to that branch, and never push it. It merges only through GitHub's **merge
  queue** (ruleset "Production: merge queue", 2026-12-22, admins included): CI must be green on the
  PR, then **`scripts/queue.sh <n> [<n>…]`** adds it to the queue (it refuses a PR whose required
  checks aren't green; with no arguments it lists the queue). The queue tests it on top of the
  current tip plus anything queued ahead and merges that exact commit when verify, rules and e2e
  pass. Never `gh pr merge` (it asks for auto-merge, which is off, and fails), never "update branch"
  to catch up, and never build a batch branch: queue several ready PRs at once and the queue builds
  them together, one deploy.
- **Browser tests run only in the queue** (2026-12-23). A PR's green `e2e (1)` to `e2e (4)` are
  stand-ins that test nothing; never report them as browser tests passing. Before queueing a change
  a browser test covers, run those specs locally, or the whole suite on the branch with
  `gh workflow run ci.yml --ref <branch>`. **After queueing, watch until it merges**: a failure
  drops the PR out of the queue with nothing shipped, and `gh run list --event merge_group` finds
  the run.
- **Develop locally; use staging on purpose.** Iterate with `npm run dev` or `npm run dev:staging`.
  Put a change on staging with `scripts/stage.sh <branch> [<branch>…]`, which makes staging exactly
  production plus those branches in one build; never merge into `staging` by hand. Whether a change
  needs staging is judged by its risk: a new way of writing or deleting stored data, purchases or
  entitlements, Print or export behaviour on real devices, sign-in, rules, or a CookPilot contract
  change earn a rehearsal; a small, fully tested fix in those areas, copy, marketing, isolated UI,
  docs and tooling don't. Each PR says in one line whether it was staged and why.
- **Merging is a production deploy, under Amelia's standing approval rules**
  ([docs/workstreams.md](docs/workstreams.md), 2026-12-14). Fixes, docs, tooling and work she has
  already approved merge without asking once `npm run verify` and CI are green and any staging check
  the change needs is done. A new feature or design direction, pricing,
  credentials, configuration, deleting anything, and customer emails still need her. Queue a PR
  only once its own CI is green, since joining the queue is the decision to ship it.
- **Which work is whose:** [docs/workstreams.md](docs/workstreams.md). Pick one workstream, claim it
  through its branch and roadmap row, and record where it stands before stopping. No workstream
  depends on a particular conversation.
- **One merge at a time, no cadence** (Amelia, 2026-12-15). Merge ready PRs one after another: check
  `gh pr list` and any session running a release queue, wait for each deploy to go live, then check
  the change in the live JavaScript with curl before the next merge. No waiting period between
  releases.
- **After a deploy, checks run themselves** (`.github/workflows/after-deploy.yml`): every production
  deploy checks its pages and `/print`'s scripts, and a deploy that changed export or sign-in code
  starts that monitor check. A red run emails Amelia.
- **Production in a browser, only when a change needs it** (Amelia, 2026-12-17): designated test
  accounts only, analytics opted out (`?optout`, and no PostHog request leaves), no customer data,
  no paid APIs (paste imports only, no link or photo imports, no purchases), and anything created
  is deleted in the same run. The production guard still asks Amelia first.
- **Nobody runs the reliability report after a release** (Amelia, 2026-12-30). `recipeprinter-monitor`
  reads production's failures every day, saves and recovery included, and emails Amelia when one
  crosses its line. `node scripts/reliability-report.mjs 1` is for finding out why it did, and for a big
  release's day 3 and day 7 reads ([docs/post-release-evaluation.md](docs/post-release-evaluation.md)).
  A change that adds a way to fail adds its signal to the monitor. Risky changes (saves, purchases,
  stored data) get a staging rehearsal first.
- **Analytics, attribution, privacy and debugging are part of every change** (Amelia, 2026-12-30), not
  something to audit later. When you build or change anything a cook does, buys or can fail at, work
  through "What every change owes" in [docs/analytics.md](docs/analytics.md) and say in the PR what it
  records, or that there is nothing to record. `lib/analyticsRules.test.ts` enforces what a test can:
  when it fails, fix the change, don't loosen the rule. Automatic click tracking stays off, and
  recordings keep showing what customers see; changing either needs Amelia. This repo is public: how
  many bought and what it earned stay in the private monitor repo, never in docs, comments or PRs.
- **Recovery:** production Firestore has 7-day point-in-time recovery, daily backups kept 14 days
  and delete protection ([docs/firestore-recovery.md](docs/firestore-recovery.md)). Deleted Storage
  photos are kept 7 days.

## What isn't shipped: run `npm run unshipped`

Asked what work is uncommitted, unmerged or not live, run `npm run unshipped` in the main
checkout (`-- --all` for every worktree) and report what it prints. Don't reason it out from
`git cherry`, `git log` or branch lists: ships are cherry-picked and squashed PRs, so those call
most live work missing, and on 2026-12-08 two customer fixes committed straight to the main
checkout sat unnoticed among 88 false alarms. The script checks each commit by patch, subject
and whether prod holds its lines (now or once), and lists uncommitted edits.

Commits made in the main checkout have no branch or PR, so nothing else will ever surface them.

## Deployment

Production is the **`recipeprinter-1zf6`** Vercel project (custom domain `recipeprinter.com`). It deploys automatically via Vercel's Git integration on push — do not run `vercel deploy` / `vercel --prod` directly. A fresh checkout with no `.vercel/project.json` link creates a **brand-new Vercel project** instead of targeting the real one (this has already happened multiple times: `recipeprinter`, `recipeprinter-8bvr`, and `recipeprinter-dtap` are stale duplicates from this).

If a CLI deploy is ever truly necessary, run `vercel link` first and select the existing `recipeprinter-1zf6` project. Never accept a prompt to create a new project.

Vercel deploys production when a PR merges into `claude/wizardly-brahmagupta-w9htl1` (see Releasing).

Work branches (`claude/**`) never build on Vercel (`vercel.json` `git.deploymentEnabled`); only
production (`claude/wizardly-brahmagupta-w9htl1`) and `staging` do. The account allows 100 builds
per rolling day, and on 2026-12-14 preview builds of work branches used it up, so staging and
production builds were refused as "rate limited". `scripts/stage.sh` makes one staging build per
batch; don't re-stage per tweak.
