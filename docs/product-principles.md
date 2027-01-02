# Product principles

How RecipePrinter treats the people using it (Amelia, 2026-12-30, after an audit of the whole
experience). Read them before changing a main button, a landing page, an error message or an upgrade
prompt.

1. **Free printing isn't interrupted by an upgrade offer nobody asked for.** A dialog in front of a
   print is right only when the job itself needs a plan (4×6, a premium theme, several recipes, a
   customized design). *Test:* `e2e/print-button.spec.ts`, which presses Print and expects the print
   and no dialog.
2. **A main button does what its words say.** If something is missing, the press opens the step that
   provides it. "Scan my photo" with no photo used to say "Please add an image to start", and 16
   people pressed it 35 times in a month. *Test:* `components/ImportPanel.test.tsx`, "the photo
   button with no photo chosen".
3. **What a landing page promises is what opens.** Each page says so once, as `opensAs`. *Test:*
   `components/seo/SeoCapture.test.tsx` and `e2e/landing-import-fresh.spec.ts`.
4. **An error that recommends a next step has a button for it.** *Test:*
   `components/print/FailedImportCard.test.tsx`.
5. **Readable text never needs Pro.** Scale is free at every step, and so is the layout: Auto, Side by side
   or Stacked (Amelia, 2027-01-02). *Test:* `cardJobParity`, which
   holds the browser and the server to one answer.
6. **Customers can find and pick up any work we keep.** /projects is "My recipes" (Amelia,
   2027-01-01): every recipe we keep, to open in the editor or add to a project, in the account or
   signed out in that browser, saying which; and above them the projects, each saying whether it
   is a cookbook or recipes. One recipe printed on its own isn't a project: it is reached
   from its recipe, looking as it was left, and /print shows the recipe's name with nothing to rename
   or count. A second recipe makes it a project; a cookbook always is one. Saved work that no recipe
   leads to is always listed as a project (`lib/myRecipes.ts`). Under the home page's import box, "Pick up where you left off"
   shows up to four (Amelia, 2027-01-01): recipe cards under Print recipes,
   cookbooks under Make a cookbook, or there, with no cookbook and three or more saved recipes, those recipes and a way
   to make a cookbook from them without importing again. Never a push to sign in; nothing when there is
   too little saved; nobody sees another account's. *Tests:* `lib/savedWork.test.ts`,
   `components/SavedWorkCard.test.tsx`, `components/projects/RecipeLibrary.test.tsx`,
   `e2e/saved-work.spec.ts`, `e2e/projects-tile-actions.spec.ts`.
7. **A new upgrade prompt is measured from its first day:** shown, what the customer did, and what
   came of it, joined by one id (`docs/analytics.md`, "The upgrade journey"). *Test:*
   `lib/upgradeJourney.test.ts`.

## Never lose what a recipe says

**RecipePrinter never silently discards or alters meaningful recipe content**, in importing, editing,
formatting, printing or exporting (Amelia, 2026-12-30).

Amounts, units, ingredients, group names, steps and their order, times, temperatures, servings and the
cook's own notes are the recipe. Everything else (type size, layout, an ad, a site's chrome) is ours to
change.

- **Two different things.** A source that is missing a part is the source's: we import what's there and
  don't nag. A part left out by a limit of OURS (pages, characters, time, a card's size) is ours: read it
  another way, or tell the cook what was left out and what to do about it. Never neither.
- **Content decides the layout, not the other way round.** What doesn't fit goes on another face. No theme
  clips, hides or drops a line, and a line that runs on is marked as running on.
- **Change the form only when the meaning is the same.** "4 to 6" is not 4, and "2 - 3 cups" is not 3 cups.
  When unsure, keep the words as written.
- **A new limit ships with its message and its test**, and is recorded on the import's event.

| Where | What holds it |
|---|---|
| Reading a page, photo or caption (CookPilot) | the parity corpus, `recipeExactness`, `parserSilentLoss`, `imageReadsEverything`, `rangesAndGroupNames` |
| PDFs | `lib/pdfPlan.test.ts`, `lib/importCutShort.test.ts`, `lib/pdfText.test.ts` |
| Paprika | `lib/paprikaImport.test.ts` |
| Editing, saving, reopening, copying: every field a recipe has, new ones too | `lib/recipeFieldsKept.test.ts` |
| A download of cards matches the preview: every setting a card draws, new ones too | `lib/server/cardExport.test.ts` |
| Every theme and size, on screen and on paper | `e2e/print-overflow.spec.ts`: every word there, in order, inside the face |
| A long step across cards | `lib/stepParts.test.ts` and the same spec |
| Books: binding and trim | `e2e/export.spec.ts`, "words and photos keep clear of the binding and the trim" |

## Selling

From the monetization audit (2026-12-30). What was found, and when to read it again, is in
[post-release-evaluation.md](post-release-evaluation.md).

8. **Most people should never pay, and that's fine.** Free is for tonight's dinner. Pro is for a stack
   of recipes, matching cards or a design. Studio is for a book. Sell to the job someone has brought,
   never to everyone who prints.
9. **A plan is offered where its job begins** (contextual selling), in words about that job. Nobody
   should have to repeat a chore to find out a plan would have done it for them. An offer nobody asked
   for is a line on the page, never a dialog, and never comes between someone and a free print.
10. **An offer that stops someone's cards has a free way on**, as a button or a link. The exception is
    running out of imports with nothing to reuse. Saying no loses nothing they brought: the link, photos
    or text are still there.
11. **Say what they'll get done, not what the plan is called.** "Print the rest all at once" before
    "batch printing". People see what they'd be paying for first: the theme on their recipe, the size on
    screen, the book with their recipes in it. Payment comes at Print, Download or a second recipe.
12. **The whole price is on screen before Continue**: the amount, what it's billed as (a yearly price by
    the month also shows the year's total), and that they can cancel. What's still free is said plainly,
    and a cheaper plan that does the job is never hidden.
13. **What a plan advertises is what it unlocks**, the same in the browser and on the server. The lines
    live in `lib/planBenefits.ts` and the rules in `lib/access/plans.ts`. A new gate or benefit goes
    through those files, never a check of its own.
14. **Nothing bought is taken away**, whatever the plans become, and leaving is as easy as joining:
    cancelling is a press from Settings on any device.
15. **Improve what's there before adding to it.** More prompts, plans and discounts come last. A price,
    a plan or what's free changes only on Amelia's decision, after the bar in "Pricing decisions".
16. **Anything new that's paid can be followed from offer to use**, before it ships: seen, opened,
    closed or free way taken, Continue, checkout, bought, used, each with the door's own `trigger`. An
    offer that's only on the page counts being seen apart from being pressed. See "What every change
    owes" in [analytics.md](analytics.md). Judge it by every step and by whether people still print,
    not by a handful of sales.

What holds these without anyone remembering:

| If a change | This fails |
|---|---|
| advertises something a plan doesn't unlock, or the reverse | `lib/access/planPromises.test.ts` |
| gives the browser and server different answers about a plan | `lib/access/accessContract.test.ts` |
| shows a plan without its price, billing period or that it can be cancelled | `lib/sellingRules.test.tsx` |
| stops Print or Download with no free way on | `lib/sellingRules.test.tsx` |
| opens an offer from a door the reports don't know | `lib/sellingRules.test.tsx` |
| types one of our prices into a page instead of reading it from its product file | `lib/sellingRules.test.tsx` |
| puts an offer in front of the one free recipe while it's being read | `e2e/print-while-reading.spec.ts` |
| shows the several-recipes line to someone it isn't for, or opens a dialog by itself | `severalRecipesLine.test.tsx` |
| loses what someone brought when the import limit stops them | `components/PrinterWorkspace.test.tsx` |

The rest is judgment: whether this is the moment, and whether the words are about their job.
