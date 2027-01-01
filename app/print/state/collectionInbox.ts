"use client";

/**
 * The open cookbook's collection and what has been sent to it, live, for its
 * organizer (Collect recipes, lib/book/collection.ts). The one owner of that
 * state on /print (docs/print-architecture.md).
 *
 * - Listens to the collection document only while Collect recipes is shown for
 *   a saved book, and to its submissions only once the collection exists, so a
 *   book that never collected costs one small read.
 * - What was read belongs to the account and book it was read for, and is
 *   nothing to any other from the first render after a switch.
 * - A read that didn't happen is `failed`, never "there isn't one"
 *   (docs/keeping-work-safe.md, rule 2). Offline, Firestore answers a listener
 *   from its empty cache, which looks like an absence.
 * - Records approvals, and is the only thing that does: a submission still
 *   pending whose recipe is in the book as last saved (`savedItemIds`).
 *   Approved is final and leaves the inbox, so recording it before the book is
 *   saved would lose the recipe if the save never landed.
 * - Writes only a submission's status, as the rules allow; everything else is
 *   CookPilot's callable.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { recipePrinterUserPath } from "@/lib/firebase/recipePrinterPaths";
import {
  inboxOf,
  submissionFromStored,
  type CollectionSubmission,
  type Inbox,
  type RecipeCollection,
  type SubmissionStatus,
} from "@/lib/book/collection";

function collectionPath(uid: string, projectId: string) {
  return [...recipePrinterUserPath(uid), "collections", projectId] as const;
}

export interface CollectionInboxState {
  collection: RecipeCollection | null;
  /** Everything there is to show has answered at least once: the collection,
      and what was sent to it when there is one. */
  loaded: boolean;
  /** It couldn't be read, so nobody knows what is there. */
  failed: boolean;
  /** Reads it again. Coming back online does that by itself. */
  retry: () => void;
  inbox: Inbox;
  /** Sent recipes waiting for a decision. */
  waitingCount: number;
  setStatus: (submissionId: string, status: SubmissionStatus) => Promise<void>;
}

/** What a read gave, and whose it is (`scope`). */
interface Read<T> {
  scope: string;
  value: T;
}

const NO_SUBMISSIONS: CollectionSubmission[] = [];

export function useCollectionInbox({
  uid,
  projectId,
  enabled,
  bookItemIds,
  savedItemIds,
}: {
  uid: string | null;
  projectId: string | null;
  enabled: boolean;
  /** Every item id in the open book. */
  bookItemIds: ReadonlySet<string>;
  /** Those in it as last saved; null while that isn't known. A new function
      when the answer may have changed. */
  savedItemIds: () => ReadonlySet<string> | null;
}): CollectionInboxState {
  const scope = enabled && uid && projectId ? `${uid}/${projectId}` : null;
  const [collectionRead, setCollectionRead] = useState<Read<RecipeCollection | null> | null>(null);
  const [submissionsRead, setSubmissionsRead] = useState<Read<CollectionSubmission[]> | null>(null);
  /** The scope whose last read failed. */
  const [failedScope, setFailedScope] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Approvals being recorded, and what the save was when each was last tried. */
  const recording = useRef(new Map<string, { asOf: unknown; busy: boolean }>());

  const collectionHere = collectionRead?.scope === scope ? collectionRead : null;
  const collection = collectionHere?.value ?? null;
  const exists = collection !== null;
  const submissionsHere = exists && submissionsRead?.scope === scope ? submissionsRead : null;
  const submissions = submissionsHere?.value ?? NO_SUBMISSIONS;
  const loaded = collectionHere !== null && (!exists || submissionsHere !== null);
  const failed = scope !== null && failedScope === scope && !loaded;

  const retry = useCallback(() => {
    setFailedScope(null);
    setAttempt((count) => count + 1);
  }, []);

  useEffect(() => {
    if (!scope || !uid || !projectId) return;
    let cancelled = false;
    let answered = false;
    let unsubscribe = () => {};
    const couldNotRead = () => {
      if (!cancelled) setFailedScope(scope);
    };
    void (async () => {
      const [{ doc, onSnapshot }, { getDb }] = await Promise.all([import("firebase/firestore"), import("@/lib/firebase/db")]);
      if (cancelled) return;
      unsubscribe = onSnapshot(
        doc(getDb(), ...collectionPath(uid, projectId)),
        // Or a "not there" from the cache is never followed by the server's own.
        { includeMetadataChanges: true },
        (snap) => {
          if (!snap.exists() && snap.metadata.fromCache) {
            if (!answered) couldNotRead();
            return;
          }
          answered = true;
          setCollectionRead({ scope, value: snap.exists() ? { ...(snap.data() as RecipeCollection), id: snap.id } : null });
          setFailedScope(null);
        },
        couldNotRead,
      );
    })().catch(couldNotRead);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [scope, uid, projectId, attempt]);

  useEffect(() => {
    if (!scope || !exists || !uid || !projectId) return;
    let cancelled = false;
    let answered = false;
    let unsubscribe = () => {};
    const couldNotRead = () => {
      if (!cancelled) setFailedScope(scope);
    };
    void (async () => {
      const [{ collection: col, onSnapshot }, { getDb }] = await Promise.all([
        import("firebase/firestore"),
        import("@/lib/firebase/db"),
      ]);
      if (cancelled) return;
      unsubscribe = onSnapshot(
        col(getDb(), ...collectionPath(uid, projectId), "submissions"),
        { includeMetadataChanges: true },
        (snap) => {
          if (!answered && snap.empty && snap.metadata.fromCache) {
            couldNotRead();
            return;
          }
          answered = true;
          setSubmissionsRead({ scope, value: snap.docs.flatMap((d) => submissionFromStored(d.id, d.data()) ?? []) });
          setFailedScope(null);
        },
        couldNotRead,
      );
    })().catch(couldNotRead);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [scope, exists, uid, projectId, attempt]);

  const setStatus = useCallback(
    async (submissionId: string, status: SubmissionStatus) => {
      if (!uid || !projectId) return;
      const [{ doc, serverTimestamp, updateDoc }, { getDb }] = await Promise.all([
        import("firebase/firestore"),
        import("@/lib/firebase/db"),
      ]);
      await updateDoc(doc(getDb(), ...collectionPath(uid, projectId), "submissions", submissionId), {
        status,
        decidedAt: serverTimestamp(),
      });
    },
    [uid, projectId],
  );

  const inbox = useMemo(() => inboxOf(submissions, bookItemIds), [submissions, bookItemIds]);

  useEffect(() => {
    if (inbox.toMarkApproved.length === 0) return;
    const saved = savedItemIds();
    for (const { id, itemId } of inbox.toMarkApproved) {
      const last = recording.current.get(id);
      if (!saved?.has(itemId) || last?.busy || last?.asOf === savedItemIds) continue;
      const attempt = { asOf: savedItemIds, busy: true };
      recording.current.set(id, attempt);
      // Refused: tried again when the book next changes or is saved, never on
      // the refusal's own snapshot. Offline, it goes when it can.
      const done = () => void (attempt.busy = false);
      setStatus(id, "approved").then(done, done);
    }
  }, [inbox, savedItemIds, setStatus]);

  return { collection, loaded, failed, retry, inbox, waitingCount: inbox.waiting.length, setStatus };
}
