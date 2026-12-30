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
3. **What a landing page promises is what opens.**
4. **An error that recommends a next step has a button for it.**
5. **Readable text never needs Pro.**
6. **Customers can find and pick up any work we keep.** How is being decided in the returning-customer
   audit; don't build toward it before then.
7. **A new upgrade prompt is measured from its first day:** shown, what the customer did, and what
   came of it, joined by one id.
