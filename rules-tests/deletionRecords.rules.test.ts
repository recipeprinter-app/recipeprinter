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
