import type { CroppedPhoto } from "@/components/PhotoField";
import { idbStore } from "@/lib/idb";
import { localStore } from "@/lib/storage";
import { mayUse } from "@/lib/workOwner";

/**
 * A cookbook's Collect recipes page while it is being set up (Amelia,
 * 2027-01-01: anyone can set one up and see it, and Studio is for publishing
 * it). Until it is published this browser has the only copy, and getting
 * Studio can reload the page twice, to sign in and to pay. So every change is
 * written down, and so is a press of Save & publish that is waiting for Studio.
 *
 * Whose it is follows lib/workOwner: made signed out, it goes to whoever signs
 * in with that book; an account's is shown to nobody else, signed out either.
 * Signing out keeps it for that account, which has no other copy. It goes when
 * it is published, or when five newer ones are kept.
 *
 * A photo from the device goes in IndexedDB: it could fill the small store the
 * open recipes are kept in.
 */
const KEY = "recipeprinter:collection-draft:v1";
const KEPT = 5;
/** As long as a plan chosen before signing in waits (lib/proUpgradeIntent). */
const PUBLISH_TTL_MS = 30 * 60 * 1000;
const photos = idbStore("recipeprinter-collection-draft", 1, "covers");

export interface CollectionDraft {
  title: string;
  ownerName: string;
  message: string;
  cover: CroppedPhoto;
}

interface Stored extends CollectionDraft {
  /** The book's id, which it has before it is saved. */
  bookId: string;
  /** Null for one made signed out. */
  ownerUid: string | null;
  at: number;
  /** The cover's bytes are in IndexedDB, not in `cover.url`. */
  photoKept?: boolean;
  /** When Save & publish was pressed and had to wait for Studio. */
  publishAt?: number;
}

const all = (): Stored[] => {
  const kept = localStore.getJson<{ drafts?: unknown }>(KEY)?.drafts;
  return Array.isArray(kept)
    ? (kept as Stored[]).filter((draft) => typeof draft?.bookId === "string" && typeof draft.title === "string" && draft.cover)
    : [];
};
const store = (drafts: Stored[]) =>
  void (drafts.length > 0 ? localStore.setJson(KEY, { drafts }) : localStore.remove(KEY));
const find = (bookId: string, uid: string | null) =>
  all().find((draft) => draft.bookId === bookId && mayUse(draft.ownerUid, uid));
const without = (bookId: string, uid: string | null) =>
  all().filter((draft) => !(draft.bookId === bookId && mayUse(draft.ownerUid, uid)));
const photoKey = (bookId: string, uid: string | null) => `${uid ?? ""}/${bookId}`;
const onlyHere = (url: string | null) => url !== null && /^(?:data|blob):/.test(url);

/** The cover each key was last written with, so typing doesn't write it again. */
const written = new Map<string, string>();

export async function keepCollectionDraft(bookId: string, uid: string | null, draft: CollectionDraft, now = Date.now()): Promise<void> {
  const before = find(bookId, uid);
  const local = onlyHere(draft.cover.url);
  const others = without(bookId, uid);
  const next: Stored = {
    ...draft,
    bookId,
    ownerUid: uid,
    at: now,
    ...(local ? { cover: { ...draft.cover, url: null }, photoKept: true } : {}),
    ...(before?.publishAt ? { publishAt: before.publishAt } : {}),
  };
  const kept = [next, ...others].slice(0, KEPT);
  store(kept);
  for (const gone of others.slice(KEPT - 1)) await photos.remove(photoKey(gone.bookId, gone.ownerUid));
  const key = photoKey(bookId, uid);
  const url = draft.cover.url;
  // Made signed out, and signed in since.
  if (before && before.ownerUid !== uid) {
    written.delete(photoKey(bookId, before.ownerUid));
    await photos.remove(photoKey(bookId, before.ownerUid));
  }
  if (!local || !url) {
    if (written.delete(key) || before?.photoKept) await photos.remove(key);
    return;
  }
  if (written.get(key) === url) return;
  written.set(key, url);
  try {
    await photos.put(key, await (await fetch(url)).blob());
  } catch {
    written.delete(key); // Read back without it, which says so.
  }
}

/** Signed out there is one cookbook at a time, and starting again makes a new
    one, so the page being set up goes to it: nothing else leads back to it. */
async function bringAlong(bookId: string): Promise<Stored | undefined> {
  const last = all().find((draft) => draft.ownerUid === null);
  if (!last) return undefined;
  const moved: Stored = { ...last, bookId, publishAt: undefined };
  if (last.photoKept) {
    const blob = await photos.get<unknown>(photoKey(last.bookId, null));
    // Written at its new place before its old one goes.
    if (blob instanceof Blob && (await photos.put(photoKey(bookId, null), blob))) await photos.remove(photoKey(last.bookId, null));
  }
  written.delete(photoKey(last.bookId, null));
  store(all().map((draft) => (sameDraft(draft, last) ? moved : draft)));
  return moved;
}

/** The one this account (or nobody, signed out) was setting up, or null.
    `photoLost`: its cover was only in this browser, and isn't any more. */
export async function readCollectionDraft(
  bookId: string,
  uid: string | null,
): Promise<{ draft: CollectionDraft; photoLost: boolean } | null> {
  const found = find(bookId, uid) ?? (uid === null ? await bringAlong(bookId) : undefined);
  if (!found) return null;
  const { title, ownerName, message, cover, photoKept } = found;
  const draft = { title, ownerName, message, cover };
  if (!photoKept) return { draft, photoLost: false };
  const blob = await photos.get<unknown>(photoKey(bookId, found.ownerUid));
  if (!(blob instanceof Blob)) return { draft, photoLost: true };
  return { draft: { ...draft, cover: { ...cover, url: URL.createObjectURL(blob) } }, photoLost: false };
}

/** It's published: the collection has it all now. */
export async function forgetCollectionDraft(bookId: string, uid: string | null): Promise<void> {
  const found = find(bookId, uid);
  store(without(bookId, uid));
  if (!found) return;
  const key = photoKey(bookId, found.ownerUid);
  written.delete(key);
  await photos.remove(key);
}

/** Save & publish was pressed, and is waiting for Studio. */
export function askToPublish(bookId: string, uid: string | null, now = Date.now()): void {
  const found = find(bookId, uid);
  if (found) store(all().map((draft) => (sameDraft(draft, found) ? { ...draft, publishAt: now } : draft)));
}
const sameDraft = (a: Stored, b: Stored) => a.bookId === b.bookId && a.ownerUid === b.ownerUid;

/** Studio was turned down: nothing publishes by itself later. */
export function forgetPublishPresses(): void {
  const drafts = all();
  if (drafts.some((draft) => draft.publishAt)) store(drafts.map((draft) => ({ ...draft, publishAt: undefined })));
}

/** Whether a press is waiting for this book. One answer per press. */
export function takePublishPress(bookId: string, uid: string | null, now = Date.now()): boolean {
  const publishAt = find(bookId, uid)?.publishAt;
  if (!publishAt) return false;
  forgetPublishPresses();
  return now - publishAt <= PUBLISH_TTL_MS;
}
