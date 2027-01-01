"use client";

import { withAnonId } from "@/lib/parser";
import type { AdoptedPhotos, CollectionState, RecipeCollection, SubmissionMethod, SubmittedRecipe } from "@/lib/book/collection";

/**
 * Collect recipes' adapter: CookPilot's `recipePrinterCollection` callable,
 * the one place collections, their links and submissions are written and
 * where the organizer's `collect_recipes` is checked (lib/book/collection.ts
 * has the rules; app/print/features/collect the organizer's UI; app/c the
 * contributor's page). Whether it shows at all: lib/collectRecipesLive.ts.
 */

export function collectionUrl(token: string, origin?: string): string {
  const base = origin ?? (typeof window !== "undefined" ? window.location.origin : "https://www.recipeprinter.com");
  return `${base}/c/${token}`;
}

/** Past the callable's own 70 s, which starts only once it has its sign-in and
    App Check tokens: waiting for those has no limit of its own. */
const CALL_DEADLINE_MS = 90_000;

async function call<T>(data: Record<string, unknown>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("The collection didn't answer in time")), CALL_DEADLINE_MS);
  });
  const answer = (async () => {
    const [{ httpsCallable }, { getFns }] = await Promise.all([
      import("firebase/functions"),
      import("@/lib/firebase/functions"),
    ]);
    return (await httpsCallable(getFns(), "recipePrinterCollection")(withAnonId(data))).data as T;
  })();
  try {
    return await Promise.race([answer, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** One key for one attempt to send or read: base64url-safe, unguessable. */
export function newCollectionKey(): string {
  return crypto.randomUUID();
}

// ---- The organizer's ---------------------------------------------------------------------------

export type OrganizerAnswer =
  | { status: "ok"; collection: RecipeCollection; state: CollectionState }
  | { status: "not_found" | "needs_plan" | "rate_limited" };

export interface CollectionDetails {
  title: string;
  message: string;
  ownerName: string;
  coverUrl: string | null;
}

export function createCollection(
  projectId: string,
  details: CollectionDetails,
  referredByCollectionId: string | null,
): Promise<OrganizerAnswer> {
  return call({ op: "create", projectId, ...details, ...(referredByCollectionId ? { referredByCollectionId } : {}) });
}

export function updateCollection(projectId: string, details: Partial<CollectionDetails>): Promise<OrganizerAnswer> {
  return call({ op: "update", projectId, ...details });
}

export function setCollectionStatus(projectId: string, status: "open" | "closed"): Promise<OrganizerAnswer> {
  return call({ op: "setStatus", projectId, status });
}

/** A new link. The old one stops at once; everything sent through it stays. */
export function replaceCollectionLink(projectId: string): Promise<OrganizerAnswer> {
  return call({ op: "regenerate", projectId });
}

/** The book is gone: its collection, link, submissions and waiting photos go too. Best effort. */
export function deleteCollectionForProject(projectId: string): Promise<void> {
  return call({ op: "deleteForProject", projectId }).then(
    () => undefined,
    (error) => console.warn("RecipePrinter: could not remove a deleted book's collection", error),
  );
}

/**
 * The organizer's own copies of a submission's photos, made before its recipe
 * goes in the book. Repeatable: the same URLs every time. A photo that isn't in
 * storage any more is counted in `missing`; storage not answering throws.
 */
export async function adoptSubmissionPhotos(projectId: string, submissionId: string): Promise<AdoptedPhotos | null> {
  const answer = await call<{ status: string; photoUrls?: string[]; missingPhotos?: number }>({ op: "adoptPhotos", projectId, submissionId });
  return answer.status === "ok" ? { photoUrls: answer.photoUrls ?? [], missing: answer.missingPhotos ?? 0 } : null;
}

/** Whether we email them when recipes are waiting: on until they turn it off. */
export async function collectionEmailsOn(projectId: string): Promise<boolean | null> {
  const answer = await call<{ status: string; on?: boolean }>({ op: "emails", projectId });
  return answer.status === "ok" ? (answer.on ?? null) : null;
}

export async function setCollectionEmails(projectId: string, on: boolean): Promise<boolean> {
  return (await call<{ status: string }>({ op: "setEmails", projectId, on })).status === "ok";
}

/** They are looking at what people sent, so there is nothing to email them about.
    Best effort: at worst one email names recipes they have seen. */
export function collectionLookedAt(projectId: string): Promise<void> {
  return call({ op: "looked", projectId }).then(() => undefined, () => undefined);
}

/** From the email's own link, signed in or not. False when its collection is gone. */
export async function turnOffCollectionEmails(offToken: string): Promise<boolean> {
  return (await call<{ status: string }>({ op: "emailsOff", offToken })).status === "ok";
}

// ---- The contributor's -------------------------------------------------------------------------

export type ContributorRefusal = "not_found" | "closed" | "paused" | "full" | "rate_limited" | "invalid" | "unavailable";

/** Whether the link takes recipes now, asked on arrival. */
export async function collectionStatusFor(token: string): Promise<CollectionState | "not_found"> {
  const answer = await call<{ status: CollectionState | "not_found" }>({ op: "status", token });
  return answer.status;
}

/**
 * Asks to read a photo or link for this collection. On "ok" the import id
 * carries a ticket the parsers accept, and the read counts against nobody's
 * allowance. A slow or failing answer is a refusal: without a ticket the
 * parser would refuse anyway, and typing the recipe in always works.
 */
export async function reserveCollectionRead(
  token: string,
  importId: string,
  timeoutMs = 8000,
): Promise<"ok" | ContributorRefusal> {
  const timeout = new Promise<"unavailable">((resolve) => setTimeout(() => resolve("unavailable"), timeoutMs));
  const answer = call<{ status: "ok" | ContributorRefusal }>({ op: "reserveParse", token, importId }).then(
    (result) => result.status,
    (): "unavailable" => "unavailable",
  );
  return Promise.race([answer, timeout]);
}

export type SubmitAnswer = { status: "ok"; submissionId: string } | { status: ContributorRefusal };

/**
 * Sends the recipe. `submissionKey` is made once per recipe on the page and
 * sent again on a retry, so a recipe whose answer was lost is stored once.
 * Changed in between, the newest (`sentAtMs`) is the one the organizer gets.
 */
export function submitToCollection(input: {
  token: string;
  submissionKey: string;
  recipe: SubmittedRecipe;
  contributorName: string;
  note: string;
  photos: string[];
  method: SubmissionMethod;
}): Promise<SubmitAnswer> {
  return call({ op: "submit", ...input, sentAtMs: Date.now() });
}
