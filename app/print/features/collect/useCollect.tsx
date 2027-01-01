"use client";

/**
 * Collect recipes on /print (lib/book/collection.ts): whether it is offered,
 * its dialog, and approving into the open book. The page calls this once and
 * gives it to Add recipes, the one way in (Amelia, 2027-01-01).
 *
 * Offered in a cookbook, signed in or not. Opening it without
 * `collect_recipes` and no collection yet opens the Studio upgrade, which
 * handles signing in; with a collection, the inbox opens paused.
 *
 * A collection belongs to a saved cookbook, and a new one left alone isn't
 * saved. Pressing it there saves the cookbook first, then opens.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCookPilotAuth } from "@/components/CookPilotAuth";
import type { CollectionView } from "@/app/print/features/collect/CollectionDialog";
import type { CollectRecipesEntry } from "@/components/import/CollectRecipesContext";
import { useCollectionInbox } from "@/app/print/state/collectionInbox";
import { useBookIdentityStore, useProjectMetaStore, usePrintJobStore, useQueueStore, useSaveStateStore, useToastStore } from "@/app/print/state/stores";
import { track } from "@/lib/analytics";
import type { Access } from "@/lib/access/plans";
import { approveSubmission, type CollectionSubmission, type RecipeCollection } from "@/lib/book/collection";
import { bookFromBaseline } from "@/lib/book/conflictMerge";
import { collectRecipesLive } from "@/lib/collectRecipesLive";
import { projectDisplayTitle } from "@/lib/project";
import { STUDIO_TRIGGERS } from "@/lib/studioUpgradeCopy";
import { retryChunkLoad } from "@/lib/retryChunkLoad";

const loadDialog = () =>
  retryChunkLoad(() => import("@/app/print/features/collect/CollectionDialog")).then((m) => m.CollectionDialog);
type CollectionDialogComponent = Awaited<ReturnType<typeof loadDialog>>;

export function useCollect({
  access,
  cookbookMode,
  openUpgrade,
  bookPhotos,
  saveBook,
}: {
  access: Pick<Access, "can">;
  cookbookMode: boolean;
  openUpgrade: (trigger: string) => void;
  /** The book's recipe photos, offered for the link's cover. */
  bookPhotos: string[];
  /** The page's Save. It may answer before writing, its status "saving". */
  saveBook: () => Promise<void>;
}): CollectRecipesEntry | null {
  const { user } = useCookPilotAuth();
  const { savedProjectId, projectAttachChecked, lastSavedAt } = useBookIdentityStore();
  const { saveStatus, projectLoading, lastSavedFingerprintRef } = useSaveStateStore();
  const { meta } = useProjectMetaStore();
  const { items } = usePrintJobStore();
  const queue = useQueueStore();
  const { showToast, showErrorToast, showDoneToast } = useToastStore();
  const [open, setOpen] = useState(false);
  /** The save asked for by opening it has answered. */
  const [saveAnswered, setSaveAnswered] = useState(false);
  const [view, setView] = useState<CollectionView>("list");
  /** Its code, fetched before it is needed: shown only once it is here, so Add
      recipes never empties and shrinks while waiting for it. */
  const [Dialog, setDialog] = useState<CollectionDialogComponent | null>(null);
  const [saved, setSaved] = useState<RecipeCollection | null>(null);
  const offered = cookbookMode && collectRecipesLive();
  const canCollect = access.can({ kind: "collect_recipes" });
  const uid = user?.uid ?? null;
  const projectId = savedProjectId ?? null;
  const bookItemIds = useMemo(() => new Set((items ?? []).map((item) => item.id)), [items]);
  // Read when asked: a save sets it just before its status, and a book that was
  // only just opened after its recipes. These are what change around it.
  const savedItemIds = useCallback(
    () => {
      const book = bookFromBaseline(lastSavedFingerprintRef.current);
      return book && new Set(book.items.map((item) => item.id));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lastSavedFingerprintRef, items, saveStatus, lastSavedAt, projectLoading, projectAttachChecked],
  );
  const state = useCollectionInbox({ uid, projectId, enabled: offered, bookItemIds, savedItemIds });

  // Its own account's too: another one's copy of this book can have its id.
  const justSaved = saved && saved.projectId === projectId && saved.ownerUid === uid ? saved : null;
  const collection = state.collection ?? justSaved;
  /** As of now, for an approval to read across its waits. Signed in as someone
      else, or in another book, nothing of this one's is waiting any more. */
  const latest = useRef({ bookItemIds, waiting: state.inbox.waiting });
  latest.current = { bookItemIds, waiting: state.inbox.waiting };
  const close = useCallback(() => setOpen(false), []);
  const back = useCallback(() => {
    if (typeof view === "object") setView("list");
    else setOpen(false);
  }, [view]);

  const getStudio = useCallback(
    (action: "create" | "reopen") => {
      track("collection_needs_plan", { collectionId: projectId ?? "", action });
      setOpen(false);
      openUpgrade(STUDIO_TRIGGERS.collect);
    },
    [openUpgrade, projectId],
  );

  const started = collection !== null;
  const { failed, retry } = state;
  const fetchDialog = started || open;
  useEffect(() => {
    if (!fetchDialog || Dialog) return;
    let stale = false;
    loadDialog().then(
      (component) => {
        if (!stale) setDialog(() => component);
      },
      (error) => {
        console.warn("RecipePrinter: Collect recipes did not load", error);
        if (stale) return;
        // The next press asks again.
        if (open) showErrorToast("Collect recipes didn't open. Try again.", null, true);
        setOpen(false);
      },
    );
    return () => {
      stale = true;
    };
    // `showErrorToast` is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchDialog, open, Dialog]);
  // Opened in a cookbook that had to be saved first, and it wasn't.
  const notSaved = open && !projectId && saveAnswered && saveStatus !== "saving";
  useEffect(() => {
    if (!notSaved) return;
    setOpen(false);
    showErrorToast("Your cookbook didn't save, so Collect recipes couldn't open. Try again.", null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notSaved]);
  /** The save as last rendered, for a press to ask of. */
  const saving = useRef({ open, saveBook });
  saving.current = { open, saveBook };
  const openCollect = useCallback(
    () => {
      if (failed) retry();
      // Not known to be there or not: no reason to sell one.
      else if (!canCollect && !started) {
        getStudio("create");
        return;
      }
      if (!projectId) {
        // Already on its way.
        if (saving.current.open) return;
        // Signed out, saving asks for sign-in and carries on from there.
        if (!uid) {
          void saving.current.saveBook();
          return;
        }
        setSaveAnswered(false);
        void saving.current.saveBook().catch(() => {}).then(() => setSaveAnswered(true));
      }
      withoutPhoto.current = [];
      setView("list");
      setOpen(true);
    },
    [canCollect, started, failed, retry, getStudio, projectId, uid],
  );

  /** Added without their photos since this was opened. */
  const withoutPhoto = useRef<string[]>([]);
  const approve = useCallback(
    async (submission: CollectionSubmission, options: { includeNote: boolean }) => {
      if (!projectId) return "failed" as const;
      const { adoptSubmissionPhotos } = await import("@/lib/collections");
      const outcome = await approveSubmission(submission, options, {
        adoptPhotos: (id) => adoptSubmissionPhotos(projectId, id),
        // As "Your recipes" adds copies: never an import, never metered.
        addToBook: (next) => queue.addReadyRecipes(next, { pickedAsMulti: true }),
        bookHas: (id) => latest.current.bookItemIds.has(id),
        stillWaiting: (id) => latest.current.waiting.some((sent) => sent.id === id),
        photoMissing: () => {
          // Several go in one after another, and each toast replaces the last.
          const titles = (withoutPhoto.current = [...withoutPhoto.current, submission.recipe.title || "Untitled recipe"]);
          showErrorToast(
            titles.length === 1
              ? `We added "${titles[0]}", but its photo couldn't be found.`
              : `We added these recipes, but couldn't find their photos: ${titles.join(", ")}.`,
            null,
            true,
          );
        },
        now: Date.now,
      });
      if (outcome === "added") track("collection_approved", { collectionId: projectId, edited: false });
      return outcome;
    },
    // `addReadyRecipes` and `showErrorToast` are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId],
  );

  /** Declining takes one press, so it can be taken back with one. */
  async function decline(submission: CollectionSubmission) {
    await state.setStatus(submission.id, "declined");
    const undo = () =>
      void state
        .setStatus(submission.id, "pending")
        .catch(() => showErrorToast("That recipe didn't come back. Try again from Declined recipes.", null, true));
    showToast(`Declined "${submission.recipe.title}"`, { label: "Undo", run: undo }, true);
  }

  // One made just now has nothing sent to it yet, so there is nothing to wait for.
  const ready = state.loaded || (justSaved !== null && !failed);
  const render = (closeWindow: () => void) =>
    projectId && Dialog ? (
      <Dialog
        projectId={projectId}
        bookTitle={projectDisplayTitle(meta, items?.find((item) => item.recipe)?.recipe?.title)}
        bookCoverUrl={meta.cover?.imageUrl ?? null}
        bookPhotos={bookPhotos}
        ownerFirstName={(user?.displayName ?? "").trim().split(/\s+/)[0] ?? ""}
        collection={collection}
        onSaved={setSaved}
        onChangesSaved={() => showDoneToast("Saved", null, true)}
        loaded={ready}
        failed={failed}
        onRetry={retry}
        view={view}
        setView={setView}
        inbox={state.inbox}
        canCollect={canCollect}
        getStudio={getStudio}
        onApprove={approve}
        onDecline={decline}
        onRestore={(submission) => state.setStatus(submission.id, "pending")}
        onBack={back}
        onClose={closeWindow}
      />
    ) : null;
  // Add recipes draws it when it was opened there, so that adding what was sent
  // can close both.
  const page = open && projectId && Dialog ? render : null;

  return useMemo(
    () =>
      offered
        ? { open: openCollect, opening: open && !page, page, close, started, locked: !canCollect, waitingCount: state.waitingCount }
        : null,
    [offered, openCollect, open, page, close, started, canCollect, state.waitingCount],
  );
}
