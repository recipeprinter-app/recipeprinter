# Keeping work safe

What has to stay true whenever code touches a cook's recipes, edits, projects or cookbooks, or what
happens when a service fails. From the data integrity audit of 2026-12-30, which put each case below
through the real app. Changing a stored format has its own rules in CLAUDE.md ("Changes to stored
data ship readers first").

## Where work lives

| Copy | Lasts | Holds |
|---|---|---|
| The tab (session storage) | Until the tab closes | What is on screen |
| The browser's draft and shelf (`lib/workingDraft.ts`, `lib/localProjects.ts`) | Until the browser clears it. Safari can after 7 days without a visit | The last open work, and projects not in an account. 40 at most |
| The account (`lib/printProjects.ts`) | Until the cook deletes it | Every saved project, with a `revision` |

Signed out, the browser is the only copy. That is the product's choice (nobody owns anything signed
out), and why saving is offered.

## The rules

1. **New work never takes an open project's id.** Anything that puts different work on screen (an
   import from a landing page, a new project, a reopened one) files what was open and starts its own
   identity first. If the open work can't be filed, keep both on screen.
2. **"Couldn't read" is never "not there".** A failed read throws; only a successful read that found
   nothing answers null. Treating an outage as an absence is how a book loses its identity, gets a
   second copy, or is written over.
3. **The only copy is never the one dropped or filed over.** A shelf copy the account doesn't have, or
   has an older version of, is evicted last and never replaced by another project's.
4. **A delete names the version it read.** An automatic delete, and any delete from a tab that may be
   stale, checks the revision in the same transaction. If someone saved since, nothing is deleted.
5. **A save that may pass is tried again by itself** (`app/print/state/saveRetry.ts`), and one outage
   is reported once. A refusal that won't pass (permission, too large, a newer version) is never
   retried on a timer.
6. **A save that hasn't landed can be found.** The project is written down before its first save
   (`lib/owedSaves.ts`), listed in Projects from this browser's copy, and saved when it is opened.
7. **Trying again can't make two.** Every save carries an id and a retry recognizes its own earlier
   write.
8. **Every wait ends.** Anything the cook waits on has a deadline of its own that ends in a message
   with a next step, or in keeping the work here and carrying on. Check what the SDK does by default:
   Storage's own answer was ten minutes.
9. **The status is what happened.** "Saved" only after the write landed; a dialog that failed says so
   and stays open.

## Before shipping a change here

Try it with the service it needs refused, hanging, and answering after the tab gave up, then reload,
close the tab, and open it from Projects. Two tabs on one book if it saves or deletes. Only on the
local emulators or staging. The tests to extend: `lib/printPageSave.test.tsx` (the page's saves and
opening), `lib/localProjects.test.ts` (the shelf), `lib/printProjectOwnWrites.test.ts` (account
writes and deletes), `lib/signedOutPhotos.test.ts` (where photos go), and in a browser
`e2e/work-survives.spec.ts` and `e2e/conflict-*.spec.ts`.
