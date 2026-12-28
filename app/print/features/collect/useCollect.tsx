"use client";

/**
 * Collect recipes on /print (lib/book/collection.ts): whether it is offered,
 * its dialog, and approving into the open book. The page calls this once and
 * passes the entry to the header's "⋯" and the Add dialog's sources.
 *
 * Offered in a cookbook, signed in or not. Opening it without
 * `collect_recipes` and no collection yet opens the Studio upgrade, which
 * handles signing in; with a collection, the inbox opens paused.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useCookPilotAuth } from "@/components/CookPilotAuth";
import type { CollectionView } from "@/app/print/features/collect/CollectionDialog";
import type { CollectRecipesEntry } from "@/components/import/CollectRecipesContext";
import { useCollectionInbox } from "@/app/print/state/collectionInbox";
import { useBookIdentityStore, useProjectMetaStore, usePrintJobStore, useQueueStore, useToastStore } from "@/app/print/state/stores";
import { track } from "@/lib/analytics";
import type { Access } from "@/lib/access/plans";
import { approveSubmission, type CollectionSubmission, type RecipeCollection } from "@/lib/book/collection";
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
}: {
  access: Pick<Access, "can">;
  cookbookMode: boolean;
  openUpgrade: (trigger: string) => void;
  /** The book's recipe photos, offered for the link's cover. */
  bookPhotos: string[];
}): { entry: CollectRecipesEntry | null; pane: React.ReactNode } {
  const { user } = useCookPilotAuth();
  const { savedProjectId } = useBookIdentityStore();
  const { meta } = useProjectMetaStore();
  const { items } = usePrintJobStore();
  const queue = useQueueStore();
  const { showToast, showErrorToast } = useToastStore();
  /** Where it is open: a page of Add recipes, or a window of its own. */
  const [open, setOpen] = useState<"add" | "window" | null>(null);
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
  const state = useCollectionInbox({ uid, projectId, enabled: offered, bookItemIds });

  const collection = state.collection ?? (saved?.projectId === projectId ? saved : null);
  const close = useCallback(() => setOpen(null), []);
  const back = useCallback(() => {
    if (view === "list") setOpen(null);
    else setView("list");
  }, [view]);

  const getStudio = useCallback(
    (action: "create" | "reopen") => {
      track("collection_needs_plan", { collectionId: projectId ?? "", action });
      setOpen(null);
      openUpgrade(STUDIO_TRIGGERS.collect);
    },
    [openUpgrade, projectId],
  );

  const started = collection !== null;
  const fetchDialog = started || open !== null;
  useEffect(() => {
    if (!fetchDialog || Dialog) return;
    let stale = false;
    loadDialog().then(
      (component) => {
        if (!stale) setDialog(() => component);
      },
      (error) => {
        console.warn("RecipePrinter: Collect recipes did not load", error);
        // The next press asks again.
        if (!stale) setOpen(null);
      },
    );
    return () => {
      stale = true;
    };
  }, [fetchDialog, open, Dialog]);
  const openCollect = useCallback(
    (inside?: "add") => {
      if (!canCollect && !started) {
        getStudio("create");
        return;
      }
      setView("list");
      setOpen(inside ?? "window");
    },
    [canCollect, started, getStudio],
  );

  const approve = useCallback(
    async (submission: CollectionSubmission, options: { includeNote: boolean }) => {
      if (!projectId) return "failed" as const;
      const { adoptSubmissionPhotos } = await import("@/lib/collections");
      const outcome = await approveSubmission(submission, options, {
        adoptPhotos: (id) => adoptSubmissionPhotos(projectId, id),
        // As "Your recipes" adds copies: never an import, never metered.
        addToBook: (next) => queue.addReadyRecipes(next, { pickedAsMulti: true }),
        bookHas: (id) => bookItemIds.has(id),
        markApproved: (id) => state.setStatus(id, "approved"),
        now: Date.now,
      });
      if (outcome === "added") track("collection_approved", { collectionId: projectId, edited: false });
      return outcome;
    },
    // `addReadyRecipes` is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId, bookItemIds, state.setStatus],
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
        loaded={state.loaded}
        inside={open === "add"}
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
  // One made just now has nothing sent to it yet, so there is nothing to wait for.
  const ready = collection !== null && (state.loaded || saved?.projectId === projectId);
  // Takes over Add recipes only with all of it to show. Until then Add recipes
  // stays as it is, and setting a collection up opens over it.
  const page = open === "add" && projectId && Dialog && ready ? render : null;

  const entry = useMemo(
    () =>
      offered
        ? { open: openCollect, page, back, close, started, locked: !canCollect, waitingCount: state.waitingCount }
        : null,
    [offered, openCollect, page, back, close, started, canCollect, state.waitingCount],
  );

  return { entry, pane: offered && (open === "window" || (open === "add" && !collection)) ? render(close) : null };
}
