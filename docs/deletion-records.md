# A deleted project stays deleted

**The problem.** Delete a book on one device while another still has it open, and the other's next
save finds nothing and creates it again. Reproduced 2026-12-30. Roadmap row 59.

**The fix.** A delete also writes a small record: the project's id, when, and its last revision. No
title, no recipe, about 100 bytes, kept for good (a browser's copy can come back at any age). A save
that finds the record doesn't bring the project back.

**Status, 2026-12-31: nothing is in production.** Amelia approved the direction. The rules for steps
1 and 3 are written and tested; step 2, the app, isn't built.

## What changes in the database

One new collection: `products/recipePrinter/users/{uid}/printProjectTombstones/{projectId}`
`{ deletedAt, lastRevision }`. **No existing document is read, moved or rewritten, and there is no
backfill.** Projects deleted before step 2 have no record, so an old tab can still bring one of
those back.

| Step | What ships | Who notices | Needs Amelia |
|---|---|---|---|
| 1. Rules allow the record (`claude/deletion-records`) | An owner may read and create one, only for a project that is gone. Never change or delete it | Nobody: nothing writes it yet | Yes, production rules |
| 2. The app writes and honours it | Deletes write it in the same transaction. A save reads it only when the project is missing, so an ordinary save costs nothing more | Someone whose open project was deleted elsewhere: their copy stays in the browser, saving stops, and they choose to keep it as a new project or let it go | Normal release, with a staging rehearsal |
| 3. Rules enforce it (`claude/deletion-records-enforced`), at least 7 days later | The three rules below | Tabs still on a release from before step 2 | Yes, production rules |

Step 3's rules: creating a project is refused when its record exists; deleting one needs its record in
the same write, and is refused for a bought book (a partner's unlock isn't a purchase); recipes are
written or deleted only together with their project.

## Compatibility

- **Step 1:** none. It only adds permission.
- **Step 2:** a tab on the old release can still bring a project back, as today. Nothing gets worse.
- **Step 3:** a tab from before step 2 can't delete a project (it says so) or bring one back (its copy
  stays in that browser). A reload fixes both. Every save the app makes, on any release since recipes
  were split out on 2026-09-04, writes the project and its recipes together, so none is refused.
- **Before step 2 ships:** an emptied card job is deleted by itself while the tab keeps its id, so
  the next recipe must start a new project. New work that happens to carry a deleted id (the same
  recipes give the same id) takes a new one, silently. A retried delete reads the record first,
  since a record can't be written twice.
- **Closing an account** is done by hand today. It must remove this collection with the rest.
- **Collect recipes** has its own rules on staging. The two don't overlap.

## Rollback

| Step | Undo | What is left behind |
|---|---|---|
| 1 | Deploy the previous rules | Nothing |
| 2 | Revert the PR | Records nothing reads. Every project stays readable: its own form doesn't change |
| 3 | Deploy step 1's rules, about a minute to take effect | Back to step 2 |

No step loses a project. If a cook deletes one by mistake, recovery is what it is today (7 days,
[firestore-recovery.md](firestore-recovery.md)), plus removing its record by hand.

## Proof so far

- `rules-tests/deletionRecords.rules.test.ts`, 7 tests, acting as a tab that knows nothing of records.
  The four that enforce it failed on step 1's rules and pass on step 3's. They also hold every kind
  of save: new, whole, split into 16 parts, joined again, unchanged recipes, renamed.
- **On real Firestore (staging, 2026-12-31)**, because the emulator doesn't count how many documents a
  rule looks at: a book split into 16 parts was created, saved and deleted with step 3's rules, the
  delete without a record and the old tab's save were refused, and staging's own rules were put back.

## Still to write, with step 2

- `lib/printProjectOwnWrites.test.ts`: a delete writes its record in the same transaction; a save that
  finds a record never creates that id; a retried delete that already landed is a success.
- `lib/printPageSave.test.tsx`: the stale tab keeps its copy, stops retrying and offers both choices;
  emptying a card job and adding a recipe makes a new project.
- One browser test: deleted in one tab, edited in another.
- `project_save_failed` gains `deleted_elsewhere`, listed in the monitor. After step 3, the monitor's
  `permission` signal already goes red at one person.
