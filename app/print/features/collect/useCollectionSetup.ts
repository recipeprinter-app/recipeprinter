"use client";

/**
 * Setting a collection up, before there is one (Amelia, 2027-01-01): anyone
 * can fill in the page and see it, signed in or not, in a cookbook saved or
 * not. Save & publish is what takes Studio, and then the cookbook's save.
 *
 * What is typed is written down as it changes (lib/collectionDraft), and so is
 * a press that had to wait for Studio. Signing in and paying can each reload
 * the page, so the press carries on from there: once they have Studio, on this
 * cookbook, the form opens as they left it and publishes.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  askToPublish,
  forgetCollectionDraft,
  keepCollectionDraft,
  readCollectionDraft,
  takePublishPress,
  type CollectionDraft,
} from "@/lib/collectionDraft";

const NOT_SAVED = "Your cookbook didn't save, so your page isn't published yet. Try again.";

export function useCollectionSetup(page: {
  uid: string | null;
  /** The book's id, saved or not. */
  bookId: string;
  /** Its id in the account, once saved. */
  projectId: string | null;
  saveStatus: string | null | undefined;
  canCollect: boolean;
  /** The book is all here, and whether it has a collection is known. */
  ready: boolean;
  started: boolean;
  open: boolean;
  /** Opens the form. */
  show: () => void;
  getStudio: () => void;
  /** The page's Save. It may answer before writing, its status "saving". */
  saveBook: () => Promise<void>;
}) {
  const { uid, bookId, projectId, canCollect, ready, started, open } = page;
  const latest = useRef(page);
  latest.current = page;

  // Read once each time it opens, and not again as it's typed in.
  const [read, setRead] = useState<{ bookId: string; kept: Awaited<ReturnType<typeof readCollectionDraft>> } | null>(null);
  const reading = open && !started && read?.bookId !== bookId;
  useEffect(() => {
    if (!open) setRead(null);
  }, [open]);
  useEffect(() => {
    if (!reading) return;
    let stale = false;
    void readCollectionDraft(bookId, latest.current.uid).then((kept) => {
      if (!stale) setRead({ bookId, kept });
    });
    return () => {
      stale = true;
    };
  }, [reading, bookId]);

  const keep = useCallback((draft: CollectionDraft) => {
    const { bookId, uid, started } = latest.current;
    return started ? Promise.resolve() : keepCollectionDraft(bookId, uid, draft);
  }, []);

  /** A save asked for here, and what to call once it has landed or hasn't. */
  const saving = useRef<{ answered: boolean; done: (saved: boolean) => void } | null>(null);
  const settle = useCallback(() => {
    const waiting = saving.current;
    if (!waiting) return;
    const { projectId, saveStatus } = latest.current;
    if (projectId) {
      saving.current = null;
      waiting.done(true);
    } else if (waiting.answered && saveStatus !== "saving") {
      saving.current = null;
      waiting.done(false);
    }
  }, []);
  const [answers, setAnswers] = useState(0);
  useEffect(settle, [settle, projectId, page.saveStatus, answers]);
  // Closed while it waited: that press is over.
  useEffect(() => {
    if (open) return;
    saving.current?.done(false);
    saving.current = null;
  }, [open]);

  /** Everything publishing needs first. Null to go on, else what to say: nothing
      when Studio's own dialog is what opened. */
  const prepare = useCallback(async (draft: CollectionDraft): Promise<string | null> => {
    await keep(draft);
    const { uid, bookId, canCollect, projectId, saveBook } = latest.current;
    if (!canCollect) {
      askToPublish(bookId, uid);
      latest.current.getStudio();
      return "";
    }
    if (projectId) return null;
    const saved = await new Promise<boolean>((done) => {
      const waiting = { answered: false, done };
      saving.current = waiting;
      void saveBook()
        .catch(() => {})
        .then(() => {
          waiting.answered = true;
          setAnswers((count) => count + 1);
        });
    });
    return saved ? null : NOT_SAVED;
  }, [keep]);

  // They have Studio now: the press that asked for it carries on.
  const [publishSignal, setPublishSignal] = useState(0);
  // Once per press: opened again later, it waits to be asked.
  useEffect(() => {
    if (!open) setPublishSignal(0);
  }, [open]);
  useEffect(() => {
    if (!uid || !canCollect || !ready) return;
    if (!takePublishPress(bookId, uid) || started) return;
    setPublishSignal((count) => count + 1);
    latest.current.show();
  }, [uid, canCollect, ready, bookId, started]);

  const published = useCallback(() => forgetCollectionDraft(latest.current.bookId, latest.current.uid), []);

  return { reading, draft: read?.bookId === bookId ? read.kept : null, keep, prepare, publishSignal, published };
}
