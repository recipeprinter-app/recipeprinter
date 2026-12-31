import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentData,
} from "firebase/firestore";
import { deleteObject, getBytes, listAll, ref, uploadBytes } from "firebase/storage";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

/**
 * Who may do what to every path in firestore.rules and storage.rules, tried for real.
 *
 * Each path belongs to the account "owner". Every operation is tried by everyone below, and has to
 * be refused unless the table says otherwise. A `match` that isn't in the table fails, so a new path
 * can't ship with only its happy case tested.
 */
const EVERYONE = ["owner", "stranger", "anonymous", "signedOut"] as const;
type Who = (typeof EVERYONE)[number];
type Access = Partial<Record<"get" | "list" | "create" | "update" | "delete", readonly Who[]>>;
const OWNER: readonly Who[] = ["owner"];
const ALL_OF_IT: Access = { get: OWNER, list: OWNER, create: OWNER, update: OWNER, delete: OWNER };
const DROP_BOX: Access = { create: EVERYONE };
/** Storage counts replacing a file as adding one (roadmap row 130). Nobody may read, list or delete. */
const PHOTO_DROP_BOX: Access = { create: EVERYONE, update: EVERYONE };

const RULES = { firestore: readFileSync(resolve("firestore.rules"), "utf8"), storage: readFileSync(resolve("storage.rules"), "utf8") };

/** Every `match` in a rules file, with the paths it's nested in. */
function matchPaths(source: string): string[] {
  const text = source.replace(/\/\/.*$/gm, "");
  const open: Array<string | null> = [];
  const found: string[] = [];
  for (const token of text.matchAll(/match\s+(\/\S+)\s*\{|\{(?=\s*$)|^\s*\}/gm)) {
    if (token[1]) {
      open.push(token[1]);
      found.push(open.filter(Boolean).join(""));
    } else if (token[0].trim() === "}") open.pop();
    else open.push(null);
  }
  return found.map((path) => path.replace(/^\/(databases\/\{database\}\/documents|b\/\{bucket\}\/o)/, "")).filter(Boolean);
}

const USER = "/products/recipePrinter/users/{uid}";
const recipe = { title: "Pie", ingredients: [], instructions: [] };
const project = { id: "x", ownerUid: "owner", revision: 1, kind: "cookbook", sections: [], settings: {}, createdAt: 1, updatedAt: 1 };
const failedImport = {
  product: "recipeprinter", source: "url", category: "blocked", reason: "r", payload: "https://a.example/pie",
  createdAt: 1, occurrenceCount: 1,
};

/** `doc` is what's stored and what's created; `change` is an update a working app makes. */
const FIRESTORE: Record<string, { at: string; doc: DocumentData; change: DocumentData; allowed: Access }> = {
  "/users/{userId}": { at: "users/owner", doc: { name: "A" }, change: { name: "B" }, allowed: { ...ALL_OF_IT, list: [] } },
  "/users/{userId}/recipes/{recipeId}": { at: "users/owner/recipes/x", doc: recipe, change: { title: "B" }, allowed: ALL_OF_IT },
  "/users/{userId}/recipes/{recipeId}/detail/{docId}": {
    at: "users/owner/recipes/x/detail/x", doc: recipe, change: { title: "B" }, allowed: ALL_OF_IT,
  },
  "/users/{userId}/recipes/{recipeId}/versions/{versionId}": {
    at: "users/owner/recipes/x/versions/x", doc: recipe, change: { title: "B" }, allowed: ALL_OF_IT,
  },
  "/app_health/{docId}": { at: "app_health/x", doc: { ok: true }, change: { ok: false }, allowed: {} },
  "/debugInbox/{docId}": {
    at: "debugInbox/x",
    doc: failedImport,
    change: { occurrenceCount: increment(1), lastFailedAt: serverTimestamp() },
    allowed: { create: EVERYONE, update: EVERYONE },
  },
  "/sharedRecipes/{shareId}": {
    at: "sharedRecipes/x", doc: { ...recipe, sharedByUserId: "owner" }, change: { title: "B" },
    allowed: { get: EVERYONE, create: OWNER, delete: OWNER },
  },
  "/sharedRecipes/{shareId}/items/{slug}": {
    at: "sharedRecipes/_slugs/items/x", doc: { shareId: "x" }, change: { shareId: "y" }, allowed: { get: EVERYONE, list: EVERYONE },
  },
  [USER]: {
    at: "products/recipePrinter/users/owner",
    doc: { createdAt: serverTimestamp(), lastSeenAt: serverTimestamp(), email: null, displayName: null, photoURL: null, providerIds: [] },
    change: { lastSeenAt: serverTimestamp() },
    allowed: { get: OWNER, create: OWNER, update: OWNER },
  },
  [`${USER}/printProjects/{projectId}`]: {
    at: "products/recipePrinter/users/owner/printProjects/x", doc: project, change: { revision: 2 }, allowed: ALL_OF_IT,
  },
  [`${USER}/printProjects/{projectId}/content/{contentId}`]: {
    at: "products/recipePrinter/users/owner/printProjects/x/content/x", doc: { sections: [] }, change: { sections: [1] }, allowed: ALL_OF_IT,
  },
  [`${USER}/linkedRecipes/{recipeId}`]: {
    at: "products/recipePrinter/users/owner/linkedRecipes/x",
    doc: { recipe, rev: 1, projectIds: ["x"], members: {} }, change: { rev: 2 }, allowed: ALL_OF_IT,
  },
  [`${USER}/recipes/{recipeId}`]: {
    at: "products/recipePrinter/users/owner/recipes/x",
    doc: { recipe, title: "Pie", importedAt: 1 }, change: { title: "B" }, allowed: ALL_OF_IT,
  },
  [`${USER}/cookbookUnlocks/{unlockId}`]: {
    at: "products/recipePrinter/users/owner/cookbookUnlocks/x", doc: { projectId: "x" }, change: { projectId: "y" },
    allowed: { get: OWNER, list: OWNER },
  },
  "/products/recipePrinter/sharedRecipeCards/{slug}": {
    at: "products/recipePrinter/sharedRecipeCards/x", doc: { published: true }, change: { published: false }, allowed: { get: EVERYONE },
  },
  "/products/recipePrinter/feedback/{feedbackId}": {
    at: "products/recipePrinter/feedback/x",
    doc: { type: "idea", message: "Hello", status: "new", source: "recipeprinter-footer" }, change: { message: "B" }, allowed: DROP_BOX,
  },
  "/products/recipePrinter/gallerySubmissions/{submissionId}": {
    at: "products/recipePrinter/gallerySubmissions/x",
    doc: { email: null, imagePath: "recipeprinter/gallery-submissions/x.jpg", status: "new", source: "fresh-off-the-printer" },
    change: { email: "b@example.test" }, allowed: DROP_BOX,
  },
};

/** Here `update` is writing over a file that exists. */
const STORAGE: Record<string, { at: string; allowed: Access }> = {
  "/recipe-images/{userId}/{allPaths=**}": { at: "recipe-images/owner/x.jpg", allowed: ALL_OF_IT },
  "/recipeprinter/exports/{path=**}": { at: "recipeprinter/exports/x/book.jpg", allowed: { get: EVERYONE } },
  "/recipeprinter/photos/users/{uid}/{path=**}": {
    at: "recipeprinter/photos/users/owner/x.jpg", allowed: { ...ALL_OF_IT, get: EVERYONE },
  },
  "/recipeprinter/photos/anonymous/{anonymousOwnerId}/{path=**}": {
    at: "recipeprinter/photos/anonymous/owner/x.jpg", allowed: { get: EVERYONE },
  },
  "/recipeprinter/photos/{legacyOwner}/{allPaths=**}": { at: "recipeprinter/photos/owner/x.jpg", allowed: { get: EVERYONE } },
  "/recipeprinter/debug/failed-imports/{path=**}": { at: "recipeprinter/debug/failed-imports/x.jpg", allowed: PHOTO_DROP_BOX },
  "/recipeprinter/gallery-submissions/{path=**}": { at: "recipeprinter/gallery-submissions/x.jpg", allowed: PHOTO_DROP_BOX },
  "/debug/failed-imports/{allPaths=**}": { at: "debug/failed-imports/x.jpg", allowed: PHOTO_DROP_BOX },
  "/{path=**}": { at: "anything/else.jpg", allowed: {} },
};

let environment: RulesTestEnvironment;
beforeAll(async () => {
  environment = await initializeTestEnvironment({
    // Its own project, so the other rules file can run beside it. No ports: the emulators say
    // where they are, so this runs on any ports while another checkout holds the usual ones.
    projectId: "recipeprinter-rules-matrix",
    firestore: { rules: RULES.firestore },
    storage: { rules: RULES.storage },
  });
});
afterAll(() => environment.cleanup());
beforeEach(() => Promise.all([environment.clearFirestore(), environment.clearStorage()]));

const as = (who: Who): RulesTestContext =>
  who === "signedOut"
    ? environment.unauthenticatedContext()
    : who === "anonymous"
      ? environment.authenticatedContext("visitor", { firebase: { sign_in_provider: "anonymous" } })
      : environment.authenticatedContext(who, { firebase: { sign_in_provider: "password" } });

/** Tries an operation as everyone, starting afresh each time, and names whoever got the wrong answer. */
async function tryAsEveryone(
  allowed: Access,
  operation: keyof Access,
  prepare: () => Promise<unknown>,
  attempt: (context: RulesTestContext) => Promise<unknown>,
) {
  const got: Who[] = [];
  for (const who of EVERYONE) {
    await prepare();
    // assertSucceeds/assertFails tell a refusal from any other error, which is thrown on.
    const refused = await assertFails(attempt(as(who))).then(() => true, (error: Error) => {
      if (/Expected request to fail, but it succeeded/.test(error.message)) return false;
      throw error;
    });
    if (!refused) got.push(who);
  }
  expect(got, operation).toEqual([...(allowed[operation] ?? [])]);
}

describe("every path in the rules is in the table", () => {
  test("Firestore", () => expect(matchPaths(RULES.firestore).sort()).toEqual(Object.keys(FIRESTORE).sort()));
  test("Storage", () => expect(matchPaths(RULES.storage).sort()).toEqual(Object.keys(STORAGE).sort()));
});

describe("Firestore: who may do what", () => {
  for (const [path, { at, doc: stored, change, allowed }] of Object.entries(FIRESTORE)) {
    const empty = () => environment.clearFirestore();
    const seeded = () =>
      environment.withSecurityRulesDisabled((admin) => setDoc(doc(admin.firestore(), at), stored));
    test(path, async () => {
      await tryAsEveryone(allowed, "get", seeded, (c) => getDoc(doc(c.firestore(), at)));
      await tryAsEveryone(allowed, "list", seeded, (c) => getDocs(collection(c.firestore(), at.slice(0, at.lastIndexOf("/")))));
      await tryAsEveryone(allowed, "create", empty, (c) => setDoc(doc(c.firestore(), at), stored));
      await tryAsEveryone(allowed, "update", seeded, (c) => updateDoc(doc(c.firestore(), at), change));
      await tryAsEveryone(allowed, "delete", seeded, (c) => deleteDoc(doc(c.firestore(), at)));
    });
  }
});

describe("Storage: who may do what", () => {
  const photo = new Uint8Array([0xff, 0xd8, 0xff]);
  const jpeg = { contentType: "image/jpeg" };
  for (const [path, { at, allowed }] of Object.entries(STORAGE)) {
    const empty = () => environment.clearStorage();
    const seeded = () => environment.withSecurityRulesDisabled(async (admin) => void (await uploadBytes(ref(admin.storage(), at), photo, jpeg)));
    test(path, async () => {
      await tryAsEveryone(allowed, "get", seeded, (c) => getBytes(ref(c.storage(), at)));
      await tryAsEveryone(allowed, "list", seeded, (c) => listAll(ref(c.storage(), at.slice(0, at.lastIndexOf("/")))));
      await tryAsEveryone(allowed, "create", empty, (c) => uploadBytes(ref(c.storage(), at), photo, jpeg).then());
      await tryAsEveryone(allowed, "update", seeded, (c) => uploadBytes(ref(c.storage(), at), photo, jpeg).then());
      await tryAsEveryone(allowed, "delete", seeded, (c) => deleteObject(ref(c.storage(), at)));
    });
  }
});

describe("a saved project", () => {
  const at = "products/recipePrinter/users/owner/printProjects/x";
  const saved = () => environment.withSecurityRulesDisabled((admin) => setDoc(doc(admin.firestore(), at), { ...project, revision: 4 }));

  test("is only replaced by the revision after the one stored, by its owner, under its own id", async () => {
    await saved();
    const mine = doc(as("owner").firestore(), at);
    for (const [why, change] of Object.entries({
      "a tab holding an older copy": { revision: 4 },
      "a much older copy": { revision: 2 },
      "a skipped revision": { revision: 6 },
      "no new revision": { updatedAt: 2 },
      "handed to someone else": { revision: 5, ownerUid: "stranger" },
      "another project's id": { revision: 5, id: "y" },
    }))
      await assertFails(updateDoc(mine, change)).catch((error) => {
        throw new Error(`${why}: ${error.message}`);
      });
    await assertSucceeds(updateDoc(mine, { revision: 5 }));
  });

  test("starts at revision 1 and names its owner", async () => {
    const mine = doc(as("owner").firestore(), at);
    for (const wrong of [{ revision: 2 }, { ownerUid: "stranger" }, { id: "y" }]) {
      await assertFails(setDoc(mine, { ...project, ...wrong }));
    }
  });
});

test("an account's photo folder takes photos under 12 MB and nothing else", async () => {
  const folder = ref(as("owner").storage(), "recipeprinter/photos/users/owner");
  await assertFails(uploadBytes(ref(folder, "page.html"), new Uint8Array(8), { contentType: "text/html" }).then());
  await assertFails(uploadBytes(ref(folder, "big.jpg"), new Uint8Array(12 * 1024 * 1024), { contentType: "image/jpeg" }).then());
});
