import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, runTransaction, serverTimestamp, setDoc, setLogLevel, updateDoc, type Firestore } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, test } from "vitest";

/* The record a delete leaves behind (docs/deletion-records.md). Its own project
 * id, so it can clear the emulator without touching the other rules tests. */
let environment: RulesTestEnvironment;
beforeAll(async () => {
  setLogLevel("silent");
  environment = await initializeTestEnvironment({
    projectId: "recipeprinter-deletion-records",
    firestore: { rules: readFileSync(resolve("firestore.rules"), "utf8"), host: "127.0.0.1", port: 8088 },
  });
});
afterAll(() => environment.cleanup());
beforeEach(() => environment.clearFirestore());

const USER = "products/recipePrinter/users/cook";
const BOOK = `${USER}/printProjects/book-1`;
const RECORD = `${USER}/printProjectTombstones/book-1`;
const as = (uid: string) => environment.authenticatedContext(uid).firestore() as unknown as Firestore;
const book = (revision: number) => ({ id: "book-1", ownerUid: "cook", revision, title: "Family" });
const record = (lastRevision: number) => ({ deletedAt: serverTimestamp(), lastRevision });
const stored = (writes: Record<string, object>) =>
  environment.withSecurityRulesDisabled(async (context) => {
    for (const [path, data] of Object.entries(writes)) await setDoc(doc(context.firestore() as unknown as Firestore, path), data);
  });

/** Every part a split book can have: what a delete removes (lib/printProjects). */
const CONTENT = ["main", ...Array.from({ length: 16 }, (_, index) => `part-${index}`)];

function deleteBook(db: Firestore, { withRecord, lastRevision = 3 }: { withRecord: boolean; lastRevision?: number }) {
  return runTransaction(db, async (transaction) => {
    for (const id of CONTENT) transaction.delete(doc(db, `${BOOK}/content/${id}`));
    transaction.delete(doc(db, BOOK));
    if (withRecord) transaction.set(doc(db, RECORD), record(lastRevision));
  });
}

describe("the record of a deleted project", () => {
  test("a delete writes it in the same transaction, once", async () => {
    await stored({ [BOOK]: book(3), [`${BOOK}/content/main`]: { sections: [] } });
    const db = as("cook");
    await assertSucceeds(deleteBook(db, { withRecord: true }));
    await assertSucceeds(getDoc(doc(db, RECORD)));
    await assertFails(updateDoc(doc(db, RECORD), { lastRevision: 9 }));
    await assertFails(deleteDoc(doc(db, RECORD)));
  });

  test("it can't be written over a project that is still there, for someone else, or with anything more in it", async () => {
    await stored({ [BOOK]: book(3) });
    await assertFails(setDoc(doc(as("cook"), RECORD), record(3)));
    await stored({ [`${USER}/printProjects/other`]: { ...book(1), id: "other" } });
    const free = `${USER}/printProjectTombstones/gone`;
    await assertFails(setDoc(doc(as("stranger"), free), record(1)));
    await assertFails(setDoc(doc(as("cook"), free), { ...record(1), title: "Family" }));
    await assertFails(setDoc(doc(as("cook"), free), { deletedAt: 5, lastRevision: 1 }));
    await assertSucceeds(setDoc(doc(as("cook"), free), record(1)));
    await assertFails(getDoc(doc(as("stranger"), free)));
  });
});

/* Enforced for every version: these act as a tab that has never heard of
 * records, since that is the tab that brings a book back. */
describe("a deleted project stays deleted, whatever version asks", () => {
  const save = (db: Firestore, revision: number, content: Array<[string, "set" | "delete"]> = [["main", "set"]]) =>
    runTransaction(db, async (transaction) => {
      transaction.set(doc(db, BOOK), book(revision));
      for (const [id, write] of content) {
        const ref = doc(db, `${BOOK}/content/${id}`);
        if (write === "set") transaction.set(ref, { sections: [] });
        else transaction.delete(ref);
      }
    });

  test("saving it again under the same id is refused", async () => {
    await stored({ [RECORD]: { deletedAt: 1, lastRevision: 3 } });
    await assertFails(save(as("cook"), 1));
    await assertFails(setDoc(doc(as("cook"), BOOK), book(1)));
  });

  test("a delete needs its record, for the revision that is stored", async () => {
    await stored({ [BOOK]: book(3), [`${BOOK}/content/main`]: { sections: [] } });
    const db = as("cook");
    await assertFails(deleteBook(db, { withRecord: false }));
    await assertFails(deleteDoc(doc(db, BOOK)));
    await assertFails(deleteBook(db, { withRecord: true, lastRevision: 2 }));
    await assertSucceeds(deleteBook(db, { withRecord: true }));
  });

  test("an old release can't take the recipes and leave the book, or write them on their own", async () => {
    await stored({ [BOOK]: book(3), [`${BOOK}/content/main`]: { sections: [] } });
    const main = doc(as("cook"), `${BOOK}/content/main`);
    await assertFails(deleteDoc(main));
    await assertFails(setDoc(main, { sections: [] }));
    await assertFails(setDoc(doc(as("cook"), `${USER}/printProjects/nowhere/content/main`), { sections: [] }));
  });

  test("a bought book can't be deleted; a partner's can", async () => {
    const unlock = `${USER}/cookbookUnlocks/book-1`;
    for (const [source, check] of [["revenuecat", assertFails], ["gift", assertFails], [undefined, assertFails], ["partner", assertSucceeds]] as const) {
      await environment.clearFirestore();
      await stored({ [BOOK]: book(3), [unlock]: { projectId: "book-1", ...(source ? { source } : {}) } });
      await check(deleteBook(as("cook"), { withRecord: true }));
    }
  });

  test("every save the app makes still lands: new, whole, split into parts, joined again, unchanged recipes, renamed", async () => {
    const db = as("cook");
    const parts = CONTENT.slice(1);
    await assertSucceeds(save(db, 1));
    await assertSucceeds(save(db, 2));
    await assertSucceeds(save(db, 3, [...parts.map((id) => [id, "set"] as [string, "set"]), ["main", "delete"]]));
    await assertSucceeds(save(db, 4, [["main", "set"], ...parts.map((id) => [id, "delete"] as [string, "delete"])]));
    await assertSucceeds(save(db, 5, []));
    await assertSucceeds(updateDoc(doc(db, BOOK), { title: "Renamed", revision: 6 }));
    await assertFails(save(db, 6));
    // A new project straight into parts, as a large import is.
    await assertSucceeds(runTransaction(db, async (transaction) => {
      const big = `${USER}/printProjects/big`;
      transaction.set(doc(db, big), { ...book(1), id: "big" });
      for (const id of parts) transaction.set(doc(db, `${big}/content/${id}`), { sections: [] });
      transaction.delete(doc(db, `${big}/content/main`));
    }));
  });
});
