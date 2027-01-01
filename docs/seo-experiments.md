# Search listing experiments

The running log of title and description tests. Every change to a page's `<title>` or meta
description is recorded here with its baseline and result, so we learn which messages bring
qualified clicks and cookbook starts, not just which wording wins once. The working copy with
the full audit is the Claude doc "RecipePrinter Search Listing Audit"; this file is the record.

## Rules

- One page, one change, one primary message per test. While it runs, hold only what "What waits for a test"
  names; everything else ships.
- Baseline: the 28 days before the change, from Search Console (page filter, exact URL).
- After shipping, request indexing in URL Inspection and confirm Google shows the new title.
  A rewritten title voids the test.
- Readout: days 8 to 35 after the change. Under 1,000 impressions in that window, run 28 more days.
- Result = the page's CTR change minus the control pages' CTR change over the same windows.
- Position must stay within 1.0. If it moves more, read only queries whose position held, or call it inconclusive.
- Keep at +1.5 CTR points or better against controls; revert at -1.5 or worse; otherwise revert to the original.
- Also compare organic landers, cookbook starts and purchases for the page in PostHog (first visit from
  Google, no gclid). A message that wins clicks but loses starts is not a win.
- No cookbook-page test starts or reads out between Dec 20 and Jan 5.
- Read a page's result with the AI clicks taken out and shown beside it ("Measuring search", below). Those
  clicks come from a different kind of listing and moved a lot in December 2026, so a title can look like
  it won or lost when only the AI answers changed.
- Claims: only what the product does every time, in the words [marketing-accuracy.md](marketing-accuracy.md)
  and `lib/marketingFacts.ts` allow. Free printing has an import allowance, so never say "unlimited" about it.
  (Rows below from before 2026-12-12 describe the one-time cookbook that Studio replaced.)

## What waits for a test

Never freeze the site, or a group of pages, for a test (Amelia, 2026-12-31). A change waits only when it would
move the same number the test reads, on the same page or on one of its control pages, and the wait is short
enough to be worth the answer. Ask in order:

1. **Is the page in a running test, or one of its controls?** No: ship it.
2. **Does the change move what the test measures?** A title test reads the click rate, so a new title,
   description or H1 waits, and so does a new section that brings new searches. An image, a link, a fixed
   fact or a change after the click doesn't.
3. **Can the test still give an answer?** With too few visits to settle it by its date, or with the reading
   already muddied, end it, write "unreadable" and ship.

A broken page, a wrong claim or an accuracy fix never waits. Whatever ships gets its date and what changed in
the log, so a later read can name it.

## Measuring search

How every search read is done, so two of them can be compared (2026-12-31). Read-only. The AI figure is
recorded every week, to see a sudden change early. Pages and titles are judged monthly and at an experiment's
own date: a week of a small page is noise.

1. **Search Console, 28 days against the 28 before**, by page and by query. Write down the dates; its data
   runs two to three days behind.
2. **The same window under Performance, Generative AI features.** Write three figures every time: total,
   from AI answers, and the rest. "What Google's AI figures mean", below, says what they can't tell you.
3. **What those people did:** `node scripts/acquisition-report.mjs 28` for sources and first pages, and
   `node scripts/revenue-report.mjs 28` for sales. PostHog counts AI answers as Google Search and
   ChatGPT as its own source.
4. **Judge a page on all three.** Printing pages: imports and prints per visitor, then Pro. Cookbook
   pages: people who opened the builder, then Studio. Clicks alone never decide.
5. **Indexing, Pages:** every address in the sitemap is indexed. "Page with redirect", "noindex" and old
   addresses last crawled before October 2026 are expected.
6. **Say what else happened:** the season (November and December are gift months), a Google update, and
   every page change in the window (`lib/pageDates.json`, merged PRs).

Under 100 clicks or 30 visitors on a page, give the counts and no verdict. Figures about traffic, buyers
and money go in Marketing HQ, never in this repo, which is public.

### What Google's AI figures mean

From Google's [help page](https://support.google.com/webmasters/answer/16984139) and
[API reference](https://developers.google.com/webmaster-tools/v1/searchanalytics/query), read 2026-12-31, and
checked against our own daily figures:

- **What counts:** a click to the site, or a link to it shown, in AI Overviews or AI Mode, together. They can't be
  split. The Gemini app, ChatGPT and other assistants aren't in it. Discover has its own report.
- **Inside the totals:** it draws on the Web search type, and Google's API calls the overall figure "including
  results from generative AI features". On all 91 days to 2026-12-29, AI clicks and impressions were at or below
  the total. So add nothing: AI answers are part of Search Console's clicks.
- **"The rest" is our subtraction, not a Google figure.** Clicks subtract safely. Impressions are looser: Google
  doesn't say how one search showing us in both an AI answer and an ordinary result is counted. Never subtract
  click rates or positions.
- **History:** the click column arrived 2026-12-01, but Google's data goes back to 2026-05-18, and our daily
  clicks to 2026-06-24. Months from July 2026 on can be compared.
- **Known gaps:** AI impressions were undercounted 2026-11-09 to 11-11. Clicks weren't named as affected. Look at
  Google's [data anomalies page](https://support.google.com/webmasters/answer/6211453) before comparing.
- **Not available:** the searches, the position, or what the answer said. Totals by page can exceed the site's
  total, because two of our pages in one answer count once for the site and once each by page.
- **Same search type on both reports.** Both open on "Web (text)"; a photo search is the separate "Multimodal".

| If a change | This fails |
|---|---|
| leaves a page without its own address, title or description, or repeats another's | `lib/searchSignals.test.tsx` |
| lets a public page miss the sitemap, or submits a private one | `lib/searchSignals.test.tsx` |
| edits a page and leaves its date | `lib/pageDates.test.tsx` |
| gives a report its own definition of a visitor or buyer | `scripts/analytics-definitions.test.mjs` |

## Messages

| Message | Promise |
| --- | --- |
| No retyping | Links, screenshots and photos of handwritten cards come in as finished recipes |
| No design experience | Themes lay out the cover, chapters, contents and pages |
| Fair one-time price | $19.99 per cookbook, unlimited recipes and copies, free updates |
| Preserve family recipes | The cook's handwriting kept beside the typed recipe |
| Scattered recipes in one place | Links, screenshots, cards and Paprika recipes in one book |
| Just the recipe | Ads, life stories and comments gone |
| Free, nothing to install | No account, no extension |
| Built for paper | Layouts made to print, not to scroll |

## Controls (round 1)

Unchanged during round 1: /print-recipe-without-ads and /print-recipe-from-photo.
/convert-recipe-to-pdf left the controls on 2026-12-31: AI answers now bring most of its clicks, so it no longer
shows what an unchanged ordinary listing does, and it gained an answer about reprinting a PDF that day.

The first four pages' combined baseline (Nov 6 to Dec 3, 2026): 1,585 impressions, 80 clicks, 5.0% CTR.
That baseline still includes /print-pinterest-recipes, a control until its title and copy changed (change 9).
Re-pull it for the two that are left before any readout.

## Log

Baselines are Nov 6 to Dec 3, 2026 (28 days). Started = the day the change went live.

| # | Page | Kind | Message | Started | Base impr. | Base clicks | Base CTR | Base pos. | Readout CTR | Starts per lander | vs controls | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | /print-recipe-from-website | Test | Just the recipe | | 1,389 | 71 | 5.1% | 5.5 | | | | |
| 2 | /features | Test | Scattered recipes in one place | | 914 | 40 | 4.4% | 6.5 | | | | |
| 3 | /print-facebook-recipes | Test | Just the recipe | | 966 | 31 | 3.2% | 4.8 | | | | |
| 4 | /just-the-recipe-alternative | Test | Built for paper | | 162 | 12 | 7.4% | 10.7 | | | | |
| 5 | /cookbook-maker | Ship | No retyping, fair one-time price | | 1,005 | 26 | 2.6% | 22.8 | | | | |
| 6 | /createmycookbook-alternative | Ship | Fair one-time price | | | | | | | | | |
| 7 | /recipe-book-gift | Ship | Preserve family recipes | | | | | | | | | |
| 8 | / (description only) | Ship | Scattered recipes in one place | | | | | | | | | |
| 9 | /print-pinterest-recipes | Ship | Free, nothing to install | | | | | | | | | |
| 10 | /print-paprika-recipes | Ship | Built for paper | | | | | | | | | |
| 11 | /print-multiple-recipes (description only) | Ship | Built for paper | | | | | | | | | |
| 12 | /print-youtube-recipes | Ship | Free, nothing to install | | | | | | | | | |
| 13 | /recipe-card-printer | Ship | Built for paper | | | | | | | | | |
| 14 | /print-recipe-from-screenshot | Ship | Free, nothing to install | | | | | | | | | |
| 15 | /print-tiktok-recipes | Ship | Free, nothing to install | | | | | | | | | |
| 16 | /convert-recipe-to-pdf | Ship | Free, nothing to install | | | | | | | | | |

## Changes

1. /print-recipe-from-website
   - Was: "Print a Recipe from Any Website" / "Paste a recipe website or food blog link and turn it into a clean printable recipe card, page, or PDF."
   - Now: "Print Just the Recipe From Any Website, Free" / "Skip the ads, pop-ups and life story. Paste the link and get a clean page with only the ingredients and steps. It's free, with nothing to install."
2. /features
   - Was: "Recipe Printing Tool for Recipes Worth Keeping" / "A recipe printing tool for turning links, photos, screenshots, and text into printable recipe cards, pages, PDFs, and collections."
   - Now: "Turn Any Recipe Into a Card, a Page or a Cookbook" / "Gather recipes from links, screenshots and Grandma's handwritten cards in one place. Print a page free, make 4×6 cards with Pro, or turn them into a cookbook."
3. /print-facebook-recipes
   - Was: "How to Print a Recipe from Facebook | RecipePrinter" / "Facebook has no print button for posts. Here's how to print just the recipe from a post or Reel, without the comments or the rest of your feed."
   - Now: "How to Print a Facebook Recipe Without the Comments" / "Facebook prints the whole feed, comments and all. Paste the post or Reel link instead and you get just the recipe on a clean page, free."
4. /just-the-recipe-alternative
   - Was: "Just the Recipe Alternative for Printing" / "Comparing RecipePrinter and Just the Recipe: both clean up a recipe page, and they differ on printing, what you can bring in, and what the free tier does."
   - Now: "A Just the Recipe Alternative Built for Printing" / "Both strip a recipe page down to the ingredients and steps. RecipePrinter is built for paper: print it free as a full page, from a link, photo or social post."
5. /cookbook-maker
   - Was: "Online Cookbook Maker | Turn Any Recipes Into a Book | RecipePrinter" / "Create a cookbook online from recipes you find anywhere: links, screenshots, apps, or handwritten cards. Organize chapters, add a cover, and export a print-ready PDF."
   - Now: "Online Cookbook Maker That Skips the Retyping" / "Paste links, screenshots or photos of handwritten cards and they're laid out as your own cookbook. Try it free; $19.99 covers every recipe, copy and edit."
6. /createmycookbook-alternative (description only)
   - Was: "Compare RecipePrinter with CreateMyCookbook: what each costs, how recipes get in, and who prints the book. RecipePrinter reads recipes from links and handwritten cards, so nobody retypes them."
   - Now: "CreateMyCookbook charges for each printed copy. RecipePrinter is $19.99 once per cookbook, with unlimited recipes and copies, and nobody retypes a thing."
7. /recipe-book-gift
   - Was: "Recipe Book Gift Ideas: What to Include and How to Make One | RecipePrinter" / "Ideas for a personalized recipe book gift: what to put in it, how to gather recipes from family, and how to print it or give it as a PDF."
   - Now: "Recipe Book Gift Ideas, and How to Make One Yourself" / "What to put in a homemade recipe book, from Grandma's cards to the dish everyone asks for, and how to gather the recipes and print the finished book."
8. / (site description)
   - Was: "Paste recipes from websites, social links, photos, or text and turn them into printable recipe cards, pages, PDFs, and bound cookbooks worth keeping."
   - Now: "Paste a recipe link, screenshot or photo and print a clean copy free, with no ads and no account. Or gather your favorites into a cookbook of your own."
9. /print-pinterest-recipes (h1, intro and feature sections changed too)
   - Was: "Free Pinterest Recipe Printer" / "Turn Pinterest recipe links, screenshots, or saved recipe text into clean printable recipe pages and PDFs."
   - Now: "Print Recipes from Pinterest for Free | RecipePrinter" / "Paste a Pinterest recipe link and automatically turn it into a printable recipe page or PDF. No account required."
   - Sep 27 to Dec 26, 2026: 1,140 impressions, 38 clicks, 3.3% CTR, position 4.2.
10. /print-paprika-recipes (intro, hero image and feature sections changed too)
   - Was: "Print Recipes From Paprika | RecipePrinter" / "Open your Paprika export in RecipePrinter and print recipes one at a time as free full pages, or as 4×6 cards and several at once with Pro."
   - Now: "Print Recipes from Paprika | RecipePrinter" / "Open your Paprika export and print your favorite recipes as full pages or matching 4×6 recipe cards. Print individual recipes for free."
   - Sep 27 to Dec 26, 2026: 343 impressions, 22 clicks, 6.4% CTR, position 5.5.
11. /print-multiple-recipes (description only; the page's intro and two sections changed in the same release)
   - Was: "Print multiple recipes at once with RecipePrinter. Combine recipes from websites, screenshots, photos, text, and recipe apps into one matching set."
   - Now: "Print multiple recipes together as matching 4×6 recipe cards or full pages. Combine recipes from different sources and download them as one PDF."
12. /print-youtube-recipes (the page's intro and section headings changed in the same release)
   - Was: "Print a Recipe From YouTube | RecipePrinter" / "Paste a YouTube recipe link and turn the description, linked recipe, or available video captions into an editable recipe you can print or save."
   - Now: "Print Recipes from YouTube for Free | RecipePrinter" / "Turn YouTube recipe links into printable recipe pages and PDFs. Save the ingredients and instructions so you can cook without replaying the video."
13. /recipe-card-printer (the page's intro, a feature section and the gallery's place changed in the same release)
   - Was: "Recipe Card Printer | Make & Print 4×6 Recipe Cards" / "Turn recipes from websites, photos, screenshots, and text into printable 4×6 recipe cards. Preview your card free, choose a design, and print it at home with RecipePrinter Pro."
   - Now: "4×6 Recipe Card Printer | RecipePrinter" / "Turn recipes from websites, photos and screenshots into printable 4×6 recipe cards. Choose a design and create a matching collection for your recipe box."
14. /print-recipe-from-screenshot (the page's intro, one graphic and a new cookbook section changed in the same release)
   - Was: "Print a Recipe From a Screenshot | RecipePrinter" / "Finally cook from that recipe you screenshotted. Upload it and print it as a clean full page, or as a 4×6 recipe card with Pro, or save it as a PDF."
   - Now: "Print a Recipe from a Screenshot for Free | RecipePrinter" / "Turn recipe screenshots from social media, messages and websites into clean, editable recipes. Print your recipes or save them as PDFs for free."
15. /print-tiktok-recipes (the H1, intro and section headings changed in the same release)
   - Was: "Print TikTok Recipes | RecipePrinter" / "Paste a TikTok recipe link and turn the caption, what the creator says, or text added on screen in TikTok into an editable recipe you can print or save."
   - Now: "Print Recipes from TikTok for Free | RecipePrinter" / "Turn TikTok recipe links into printable recipe pages and PDFs. Keep your favorite recipes without having to replay cooking videos."
16. /convert-recipe-to-pdf (title and description only; approved by Amelia 2026-12-31. The page gained one answer the same day)
   - Was: "Convert a Recipe to PDF | RecipePrinter" / "Turn an online recipe, screenshot, photo, or pasted text into a clean recipe PDF you can save, print, or keep for later."
   - Now: "Convert a Recipe to PDF for Free | RecipePrinter" / "Convert recipes from websites, photos, screenshots or pasted text into clean, printable PDFs. Save and print your recipes for free."
   - Read ordinary results apart from AI answers, which bring most of this page's clicks.

## Page changes that aren't listing tests

Name these at any read that covers the page.

- 2026-12-31, /convert-recipe-to-pdf: one new answer, on cleaning up and reprinting a recipe you already have as a
  PDF. The title and description changed later that day (change 16).
- 2026-12-31, /how-to-print-a-cookbook: a worked cost for one finished cookbook in the cost section, naming
  its size, pages, binding, color, paper and date. Title and description unchanged.
- 2026-12-31, /pricing: a new opening line. Title and description unchanged.

## Queued

- /bridal-shower-recipe-book, changes the day Collect recipes goes live (row 79; approved by Amelia 2027-01-01).
  The H1, intro and invitation answer change in the same release, and /collect-recipes appears. Log it as a
  change that day, and read it 28 and 56 days later.
  - Now: "Bridal Shower Recipe Book | Turn Recipe Cards Into a Cookbook" / "Collect recipe cards from bridal shower guests, turn handwritten recipes into editable text, and create a finished recipe book for the couple."
  - Then: "Bridal Shower Recipe Book | Collect Recipes From Guests" / "Put one link in the invitation and guests can send a favorite recipe from their phone. Turn them into a bridal shower recipe book the couple can keep."
- /cookbook-maker title: no design experience, then fair one-time price, once it reaches page one.
- Homepage description: free printing against scattered recipes into a cookbook, after round 1.
- Round 2 candidate: /print-social-media-recipes.
- Not listing changes: link /features to /recipe-card-printer with "recipe card printer"; link the
  Instagram paragraph on /print-social-media-recipes to /print-instagram-recipes.
