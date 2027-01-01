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
| This browser's imported recipes (`lib/localRecipeHistory.ts`) | The same, and the oldest go past 150. Signing in moves them to the account | Recipes imported signed out |
| The account's recipes (`lib/recipeLibrary.ts`) | Until the cook deletes them, whatever happens to their projects | Every recipe imported or saved signed in. A new project takes copies, so these stay as they are |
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

10. **Work belongs to the account it was open under** (`lib/workOwner.ts`). The tab, the draft and the
    shelf each carry whose it is, and nobody else lists it, opens it, files over it or saves it. Work
    made signed out has no owner and goes to whoever signs in next, which is how a cook's first
    project reaches their account. Every reader of the shelf has to say who is asking. The home page
    names one cookbook aloud (`lib/savedWork.ts`), so it also skips a copy from before 2026-12-31
    that doesn't say whose it is.
11. **Signing out saves the open project and leaves it on screen** (`components/SignOut.tsx`,
    `lib/sessionEnd.ts`). It's the same cook, signed in or out (Amelia, 2026-12-31; for a day it
    closed instead). It is still their account's: another account signing in closes it first, and signing
    back in saves what changed meanwhile. What can't be saved is asked about, and stays in this browser
    for that account alone. Every other copy the account already holds is cleared, and leaving the page
    signed out doesn't put one back. A session Firebase ends by itself works the same way.
12. **Two at once end as one answer.** The same save, delete, approval or upload may arrive twice, from
    a second press, tab, device or retry. Each has an id or a revision that makes the second one the
    same thing or a refusal, never a second copy or a silent overwrite. Something final (an approval,
    a purchase, a delete) is recorded only once what it depends on has landed.

## What holds each rule

| Rule | Held by | Tests |
|---|---|---|
| Ownership, sign-out (10, 11) | The shelf's required account; `useAccountWork` above every effect that saves; adoption refusing another account's work | `lib/workOwner.test.ts`, "a different account" in `lib/printPageSave.test.tsx`, "signing out" in `e2e/work-survives.spec.ts` |
| Opening, filing, eviction (1, 2, 3) | `lib/releaseWorkingProject.ts`, `lib/localProjects.ts`, `app/print/state/openProject.ts` | `lib/localProjects.test.ts`, `lib/releaseWorkingProject.test.ts`, `e2e/landing-import-fresh.spec.ts` |
| Saving and trying again (5, 6, 7, 9) | `lib/printSaveWrite.ts`, `app/print/state/saveRetry.ts`, `lib/owedSaves.ts` | `lib/printPageSave.test.tsx`, `lib/printProjectOwnWrites.test.ts` |
| Deleting and two at once (4, 12) | The revision, in the transaction and in `firestore.rules` | `lib/printProjectOwnWrites.test.ts`, `rules-tests/accessMatrix.rules.test.ts` ("a saved project"), `e2e/conflict-*.spec.ts` |
| One way in to each | Only `lib/printProjects.ts` writes an account's projects, only `lib/sessionEnd.ts` signs a cook out, only their own modules touch the browser's copies | `lib/keepingWorkSafe.test.ts` |

| Nothing new skips these | Every module that keeps something in the browser is listed by whose it is; every module that writes to the server is listed | `lib/keepingWorkSafe.test.ts` |
| Every field survives a save, a reopen and a linked copy | The type check, until a new field is in the test | `lib/recipeFieldsKept.test.ts`, `lib/projectContentFromMeta.test.ts` |

**Known gap:** a tab left open can bring back a project deleted on another device. The plan is in
[engineering-roadmap.md](engineering-roadmap.md), "Release B", B1.

A failure is counted without its contents: `project_save_failed` by reason, whether a page was left
unsaved and how many first saves are waiting (`book_session_performance`), and `unsaved_edits_recovered`.
`recipeprinter-monitor` reads them daily ([reliability-monitoring.md](reliability-monitoring.md)).

## Before shipping a change here

Try it with the service it needs refused, hanging, and answering after the tab gave up, then reload,
close the tab, and open it from Projects. Two tabs on one book if it saves or deletes. Sign out, and in
as someone else, if it keeps anything in the browser. Only on the
local emulators or staging. The tests to extend: `lib/printPageSave.test.tsx` (the page's saves and
opening), `lib/localProjects.test.ts` (the shelf), `lib/printProjectOwnWrites.test.ts` (account
writes and deletes), `lib/signedOutPhotos.test.ts` (where photos go), and in a browser
`e2e/work-survives.spec.ts` and `e2e/conflict-*.spec.ts`.
