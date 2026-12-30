# Product principles

How RecipePrinter treats the people using it (Amelia, 2026-12-30, after an audit of the whole
experience). Read them before changing a main button, a landing page, an error message or an upgrade
prompt.

1. **Free printing isn't interrupted by an upgrade offer nobody asked for.** A dialog in front of a
   print is right only when the job itself needs a plan (4×6, a premium theme, several recipes, a
   customized design).
2. **A main button does what its words say.** If something is missing, the press opens the step that
   provides it. "Scan my photo" with no photo used to say "Please add an image to start", and 16
   people pressed it 35 times in a month. *Test:* `components/ImportPanel.test.tsx`, "the photo
   button with no photo chosen".
3. **What a landing page promises is what opens.**
4. **An error that recommends a next step has a button for it.**
5. **Readable text never needs Pro.**
6. **Customers can find and pick up any work we keep.** How is being decided in the returning-customer
   audit; don't build toward it before then.
7. **A new upgrade prompt is measured from its first day:** shown, what the customer did, and what
   came of it, joined by one id.

## Selling

From the monetization audit (2026-12-30). What was found, and when to read it again, is in
[post-release-evaluation.md](post-release-evaluation.md).

8. **Most people should never pay, and that's fine.** Free is for tonight's dinner. Pro is for a stack
   of recipes, matching cards or a design. Studio is for a book. Sell to the job someone has brought,
   never to everyone who prints.
9. **A plan is offered where its job begins**, in words about that job. Nobody should have to repeat a
   chore to find out a plan would have done it for them.
10. **An offer that stops someone's cards has a free way on**, as a button or a link. The exception is
    running out of imports with nothing to reuse.
11. **People see what they'd be paying for first**: the theme on their recipe, the size on screen, the
    book with their recipes in it. Payment comes at Print, Download or a second recipe.
12. **What a plan advertises is what it unlocks.** Both come from one place each: the lines in
    `lib/planBenefits.ts`, the rules in `lib/access/plans.ts`. *Tests:*
    `lib/access/planPromises.test.ts` ties the two together; `lib/access/accessContract.test.ts` has every
    account, feature and place, in the browser and on the server. A new gate or benefit goes through
    those files and tests, never a check of its own.
13. **Nothing bought is taken away**, whatever the plans become.
14. **Leaving is as easy as joining.** Cancelling is a press from Settings on any device.
15. **Improve what's there before adding to it.** More prompts, plans and discounts come last. A price,
    a plan or what's free changes only on Amelia's decision, after the bar in "Pricing decisions".
