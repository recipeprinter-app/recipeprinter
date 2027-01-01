"use client";

/**
 * Collect recipes on /print (lib/book/collection.ts): whether it is offered,
 * its dialog, and approving into the open book. The page calls this once and
 * gives it to Add recipes, the one way in (Amelia, 2027-01-01).
 *
 * Offered in a cookbook, signed in or not. Anyone can set the page up and see
 * it; publishing it asks for `collect_recipes` and saves the cookbook, which a
 * collection belongs to (useCollectionSetup). Without `collect_recipes` a
 * collection already made opens paused.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCookPilotAuth } from "@/components/CookPilotAuth";
import type { CollectionView } from "@/app/print/features/collect/CollectionDialog";
import type { CollectRecipesEntry } from "@/components/import/CollectRecipesContext";
import { useCollectionSetup } from "@/app/print/features/collect/useCollectionSetup";
import { useCollectionInbox } from "@/app/print/state/collectionInbox";
import { useAddDialogStore, useBookIdentityStore, useProjectMetaStore, usePrintJobStore, useQueueStore, useSaveStateStore, useToastStore } from "@/app/print/state/stores";
import { OPEN_COLLECT_EVENT, REVIEW_PARAM } from "@/lib/collectArrival";
import { track } from "@/lib/analytics";
import type { Access } from "@/lib/access/plans";
import { approveSubmission, type CollectionSubmission, type RecipeCollection } from "@/lib/book/collection";
import { bookFromBaseline } from "@/lib/book/conflictMerge";
import { collectRecipesLive } from "@/lib/collectRecipesLive";
import { projectDisplayTitle } from "@/lib/project";
import { STUDIO_TRIGGERS } from "@/lib/studioUpgradeCopy";
import { retryChunkLoad } from "@/lib/retryChunkLoad";
import { STUDIO_PRICE_FALLBACKS } from "@/lib/studioProduct";
import { useVisitorPrices } from "@/lib/visitorCurrency";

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
  const { savedProjectId, projectAttachChecked, lastSavedAt, workingId } = useBookIdentityStore();
  const { saveStatus, projectLoading, lastSavedFingerprintRef } = useSaveStateStore();
  const { meta } = useProjectMetaStore();
  const { items } = usePrintJobStore();
  const queue = useQueueStore();
  const { showToast, showErrorToast, showDoneToast } = useToastStore();
  const { setAddDialogFrom, setShowAddRecipeDialog, setSwapDialogOpen } = useAddDialogStore();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<CollectionView>("list");
  /** Its code, fetched before it is needed: shown only once it is here, so Add
      recipes never empties and shrinks while waiting for it. */
  const [Dialog, setDialog] = useState<CollectionDialogComponent | null>(null);
  const [saved, setSaved] = useState<RecipeCollection | null>(null);
  const offered = cookbookMode && collectRecipesLive();
  const canCollect = access.can({ kind: "collect_recipes" });
  const uid = user?.uid ?? null;
  const projectId = savedProjectId ?? null;
  const bookId = projectId ?? workingId(meta.projectId);
  const { label: localPrice } = useVisitorPrices();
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
      track("collection_needs_plan", { collectionId: bookId, action });
      // The form being set up stays as it is underneath, to come back to.
      if (action === "reopen") setOpen(false);
      openUpgrade(STUDIO_TRIGGERS.collect);
    },
    [openUpgrade, bookId],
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
  // A cookbook that isn't saved has none. One just made has nothing sent to it
  // yet, so there is nothing to wait for.
  const loaded = state.loaded || (justSaved !== null && !failed) || (!projectId && (!uid || projectAttachChecked));
  /** Filling in the form: saving the cookbook or signing in from it reads again
      whether there is a collection, and the form stays while it does. */
  const [settingUp, setSettingUp] = useState<string | null>(null);
  useEffect(() => {
    if (!open) setSettingUp(null);
    else if (loaded && !started) setSettingUp(bookId);
  }, [open, loaded, started, bookId]);
  const show = useCallback(() => {
    withoutPhoto.current = [];
    setView("list");
    setOpen(true);
  }, []);
  /** Not from Add recipes, which draws it, so that opens underneath. */
  const showOver = useCallback(() => {
    setAddDialogFrom("new");
    setSwapDialogOpen(false);
    setShowAddRecipeDialog(true);
    show();
    // State setters, all stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);
  const setup = useCollectionSetup({
    uid,
    bookId,
    projectId,
    saveStatus,
    canCollect,
    ready: offered && loaded && !projectLoading && items !== null && projectAttachChecked,
    started,
    open,
    show: () => showOver(),
    getStudio: () => getStudio("create"),
    saveBook,
  });
  const openCollect = useCallback(() => {
    if (failed) retry();
    track("collection_opened", { collectionId: bookId, started, locked: !canCollect, from: "add_recipes" });
    show();
  }, [failed, retry, show, bookId, started, canCollect]);
  // `/print?add=collect`: the new cookbook opens on it.
  useEffect(() => {
    if (!offered) return;
    const arrive = () => {
      track("collection_opened", { collectionId: bookId, started: false, locked: !canCollect, from: "landing_page" });
      showOver();
    };
    window.addEventListener(OPEN_COLLECT_EVENT, arrive);
    return () => window.removeEventListener(OPEN_COLLECT_EVENT, arrive);
  }, [offered, showOver, bookId, canCollect]);

  // From the email that recipes are waiting. Once: a reload stays where they were.
  const arrived = loaded || failed;
  useEffect(() => {
    if (!offered || !uid || !projectId || !arrived) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get(REVIEW_PARAM) !== "1" || url.searchParams.get("project") !== projectId) return;
    url.searchParams.delete(REVIEW_PARAM);
    window.history.replaceState(window.history.state, "", url);
    if (!started && !failed) return;
    track("collection_opened", { collectionId: projectId, started, locked: !canCollect, from: "email" });
    showOver();
  }, [offered, uid, projectId, arrived, started, failed, canCollect, showOver]);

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
    track("collection_declined", { collectionId: bookId });
    const undo = () =>
      void state
        .setStatus(submission.id, "pending")
        .catch(() => showErrorToast("That recipe didn't come back. Try again from Declined recipes.", null, true));
    showToast(`Declined "${submission.recipe.title}"`, { label: "Undo", run: undo }, true);
  }

  const render = (closeWindow: () => void) =>
    Dialog ? (
      <Dialog
        projectId={projectId}
        draft={setup.draft}
        studioPrice={
          canCollect
            ? undefined
            : // A Pro member pays less for it, which Studio's own dialog works out.
              access.can({ kind: "unlimited_imports" })
              ? "Studio"
              : `Studio (${localPrice(STUDIO_PRICE_FALLBACKS.monthly)}/month)`
        }
        onDraft={(draft) => void setup.keep(draft)}
        onBeforePublish={setup.prepare}
        publishSignal={setup.publishSignal}
        bookTitle={projectDisplayTitle(meta, items?.find((item) => item.recipe)?.recipe?.title)}
        bookCoverUrl={meta.cover?.imageUrl ?? null}
        bookPhotos={bookPhotos}
        ownerFirstName={(user?.displayName ?? "").trim().split(/\s+/)[0] ?? ""}
        collection={collection}
        onSaved={(next) => {
          setSaved(next);
          if (!started) void setup.published();
        }}
        onChangesSaved={() => showDoneToast("Saved", null, true)}
        loaded={loaded || settingUp === bookId}
        failed={failed}
        onRetry={retry}
        view={view}
        setView={(next) => {
          if (typeof next === "object") track("collection_reviewed", { collectionId: bookId });
          setView(next);
        }}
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
  const page = open && Dialog && !setup.reading ? render : null;

  return useMemo(
    () =>
      offered
        ? { open: openCollect, opening: open && !page, page, close, started, locked: !canCollect, waitingCount: state.waitingCount }
        : null,
    [offered, openCollect, open, page, close, started, canCollect, state.waitingCount],
  );
}
