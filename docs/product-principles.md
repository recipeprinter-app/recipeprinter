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
5. **Readable text never needs Pro.** Scale is free at every step. *Test:* `cardJobParity`, which
   holds the browser and the server to one answer.
6. **Customers can find and pick up any work we keep.** How is being decided in the returning-customer
   audit; don't build toward it before then.
7. **A new upgrade prompt is measured from its first day:** shown, what the customer did, and what
   came of it, joined by one id (`docs/analytics.md`, "The upgrade journey"). *Test:*
   `lib/upgradeJourney.test.ts`.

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
| puts an offer in front of the one free recipe while it's being read | `e2e/print-while-reading.spec.ts` |
| shows the several-recipes line to someone it isn't for, or opens a dialog by itself | `severalRecipesLine.test.tsx` |
| loses what someone brought when the import limit stops them | `components/PrinterWorkspace.test.tsx` |

The rest is judgment: whether this is the moment, and whether the words are about their job.
