"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import {
  ArrowLeftIcon,
  ICON_SIZE,
  SpinnerIcon,
  XIcon,
} from "@/components/icons";
import { CollectionInbox } from "@/app/print/features/collect/CollectionInbox";
import { CollectionRecipeView, SubmissionFacts } from "@/app/print/features/collect/CollectionRecipeView";
import { CollectionEditor } from "@/app/print/features/collect/CollectionEditor";
import { track } from "@/lib/analytics";
import { referringCollectionId } from "@/lib/collectionReferral";
import {
  createCollection,
  replaceCollectionLink,
  setCollectionStatus,
  updateCollection,
  type CollectionDetails,
  type OrganizerAnswer,
} from "@/lib/collections";
import type { ApproveOutcome, CollectionSubmission, Inbox, RecipeCollection } from "@/lib/book/collection";

/**
 * "Collect recipes": set up a cookbook's collection, share its link, and work
 * through what people send in. Collecting is Studio's, or a bought book's
 * (`collect_recipes`): without it, a collection already made is paused. Its
 * link takes nothing new, and what was sent can still be added or declined.
 * CookPilot's callable checks the same thing on every call that needs it.
 */

const DEFAULT_MESSAGE =
  "I'm putting together a cookbook and I'd love to include one of your favorite recipes!";

const STORAGE_HOSTS = ["firebasestorage.googleapis.com", "storage.googleapis.com"];
function isStoredPhoto(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    return STORAGE_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** The list, one sent recipe opened to read, or the page just published, in
    its editor with sharing it open. */
export type CollectionView = "list" | "published" | { read: string };

export function CollectionDialog({
  projectId,
  bookTitle,
  bookCoverUrl,
  bookPhotos,
  ownerFirstName,
  collection: live,
  onSaved,
  loaded,
  failed = false,
  onRetry,
  inside,
  view,
  setView,
  inbox,
  canCollect,
  getStudio,
  onApprove,
  onDecline,
  onRestore,
  onBack,
  onClose,
}: {
  projectId: string;
  bookTitle: string;
  bookCoverUrl: string | null;
  /** The book's recipe photos, offered for the cover. */
  bookPhotos: string[];
  ownerFirstName: string;
  collection: RecipeCollection | null;
  /** Made or edited: shown until the live listener catches up with it. */
  onSaved: (collection: RecipeCollection) => void;
  loaded: boolean;
  /** It couldn't be read: neither set up nor empty, as far as anyone knows. */
  failed?: boolean;
  onRetry?: () => void;
  /** Drawn as a page of the Add recipes window, not a window of its own. */
  inside: boolean;
  view: CollectionView;
  setView: (view: CollectionView) => void;
  inbox: Inbox;
  /** The organizer holds `collect_recipes` here. */
  canCollect: boolean;
  /** Opens the Studio upgrade, for collecting again. */
  getStudio: (action: "create" | "reopen") => void;
  onApprove: (submission: CollectionSubmission, options: { includeNote: boolean }) => Promise<ApproveOutcome>;
  onDecline: (submission: CollectionSubmission) => Promise<void>;
  /** A declined one, back to waiting. */
  onRestore: (submission: CollectionSubmission) => Promise<void>;
  /** One step back: to the list, then out of the collection. */
  onBack: () => void;
  /** The X: closes everything. */
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  /** Sent recipes whose note the organizer wants with them. */
  const [withNote, setWithNote] = useState<ReadonlySet<string>>(() => new Set());
  const [editing, setEditing] = useState(false);
  /** The link just replaced, until the live listener has the new one: the old
      one is dead by then, so it can't be the one they copy. */
  const [replaced, setReplaced] = useState<{ from: string; to: string } | null>(null);
  const current = live && replaced?.from === live.token ? { ...live, token: replaced.to } : live;

  async function create(details: CollectionDetails): Promise<string | null> {
    const referredBy = referringCollectionId();
    const answer: OrganizerAnswer | null = await createCollection(projectId, details, referredBy).catch(() => null);
    if (answer?.status === "needs_plan") {
      getStudio("create");
      return null;
    }
    if (answer?.status !== "ok") {
      return answer?.status === "rate_limited"
        ? "You've started a lot of collections today. Try again tomorrow."
        : "We couldn't start your collection. Check your connection and try again.";
    }
    track("collection_created", {
      collectionId: answer.collection.id,
      hasCover: Boolean(answer.collection.coverUrl),
      ...(referredBy ? { referredByCollectionId: referredBy } : {}),
    });
    onSaved(answer.collection);
    setView("published");
    return null;
  }

  /** The page's words, then whether it takes recipes, which is its own call:
      reopening is checked against their plan. Closing keeps the link and
      everything sent, so opening it again is the same link. */
  async function saveChanges(details: CollectionDetails, accepting: boolean): Promise<string | null> {
    const answer = await updateCollection(projectId, details).catch(() => null);
    if (answer?.status !== "ok") return "That didn't save. Try again.";
    onSaved(answer.collection);
    // Paused reads as off. Left off, it stays as it is and collects again with Studio.
    const open = answer.collection.status === "open";
    if (accepting && !canCollect) {
      getStudio("reopen");
      return null;
    }
    if (canCollect && accepting !== open) {
      const status = await setCollectionStatus(projectId, accepting ? "open" : "closed").catch(() => null);
      if (status?.status === "needs_plan") {
        getStudio("reopen");
        return null;
      }
      if (status?.status !== "ok") {
        return accepting
          ? "Your changes saved, but your collection didn't open. Try again."
          : "Your changes saved, but your collection didn't close. Try again.";
      }
      onSaved(status.collection);
    }
    setEditing(false);
    if (view === "published") setView("list");
    return null;
  }

  async function newLink(): Promise<string | null> {
    if (!current) return null;
    const answer = await replaceCollectionLink(projectId).catch(() => null);
    if (answer?.status === "needs_plan") {
      getStudio("reopen");
      return null;
    }
    if (answer?.status !== "ok") {
      return answer?.status === "rate_limited"
        ? "You've changed your link a lot today. Try again tomorrow."
        : "We couldn't get you a new link. Check your connection and try again.";
    }
    track("collection_link_replaced", { collectionId: answer.collection.id });
    setReplaced({ from: live!.token, to: answer.collection.token });
    onSaved(answer.collection);
    return null;
  }

  // CookPilot keeps only our own stored photos, never a website's.
  const photos = bookPhotos.filter(isStoredPhoto);

  if (!current) {
    if (loaded) {
      return (
        <Dialog onClose={onBack} labelledBy="collection-editor-title" className="sheet-scrim" panelClassName="sheet sheet--full" portal>
          <CollectionEditor
            heading="Collect recipes"
            initial={{
              title: bookTitle,
              message: DEFAULT_MESSAGE,
              ownerName: ownerFirstName,
              coverUrl: isStoredPhoto(bookCoverUrl) ? bookCoverUrl : null,
            }}
            bookPhotos={photos}
            submitLabel="Save & publish"
            onSubmit={create}
            onClose={onBack}
          />
        </Dialog>
      );
    }
    // A moment, over Add recipes: it stays as it is until the answer comes.
    if (inside && !failed) return null;
  }

  const reading = typeof view === "object" ? inbox.waiting.find((s) => s.id === view.read) : undefined;
  const atList = !reading;
  const approve = (submission: CollectionSubmission) =>
    onApprove(submission, { includeNote: withNote.has(submission.id) });

  // Added recipes are in the book behind this, so it closes on them, as every
  // other way of adding does (Amelia, 2026-12-28). Next time starts at the list.
  const added = () => {
    setView("list");
    onClose();
  };

  const page = (
    <>
      <header className="recipe-add-dialog__header">
        <div className="flex min-w-0 items-start gap-cp-2">
          {atList && !inside ? null : (
            <button type="button" className="icon-close-btn -my-cp-2 -ml-cp-2 shrink-0" onClick={onBack} aria-label="Back" autoFocus>
              <ArrowLeftIcon size={ICON_SIZE.md} />
            </button>
          )}
          <div className="min-w-0">
            <h2 id="collection-dialog-title" className={reading ? undefined : "truncate"}>
              {reading ? reading.recipe.title : "Collected recipes"}
            </h2>
            {reading ? <p className="mt-cp-1 text-cp-caption text-ink-soft">{<SubmissionFacts submission={reading} />}</p> : null}
          </div>
        </div>
        <button type="button" className="recipe-add-dialog__close icon-close-btn" onClick={onClose} aria-label="Close">
          <XIcon size={ICON_SIZE.md} />
        </button>
      </header>
      {current && reading ? (
        <CollectionRecipeView
          submission={reading}
          includeNote={withNote.has(reading.id)}
          onIncludeNote={(include) => {
            const next = new Set(withNote);
            if (include) next.add(reading.id);
            else next.delete(reading.id);
            setWithNote(next);
          }}
          onApprove={approve}
          onDecline={onDecline}
          onAdded={added}
          onDeclined={onBack}
        />
      ) : (
        <div className="recipe-add-dialog__body">
          {failed ? (
            <div className="flex flex-col items-start gap-cp-3">
              <p role="alert" className="text-cp-body">
                We couldn&apos;t load your collected recipes. Check your connection and try again.
              </p>
              <button type="button" className="btn btn-secondary" onClick={onRetry}>
                Try again
              </button>
            </div>
          ) : !current || !loaded ? (
            <div className="grid place-items-center py-cp-7" role="status" aria-label="Loading">
              <SpinnerIcon size={ICON_SIZE.lg} />
            </div>
          ) : (
            <div className="flex flex-col gap-cp-5">
              {!canCollect && current.status === "open" ? <PausedNote onGetStudio={() => getStudio("reopen")} /> : null}
              <CollectionInbox
                collection={current}
                inbox={inbox}
                onEditPage={() => setEditing(true)}
                selected={selected}
                onSelect={setSelected}
                onOpen={(s) => setView({ read: s.id })}
                onApprove={approve}
                onAdded={added}
                onRestore={onRestore}
              />
            </div>
          )}
        </div>
      )}
    </>
  );

  // Leaving the editor goes back to the book, with nothing left open over it.
  // Saving shows the list again.
  const closeEditor = () => {
    setEditing(false);
    if (view === "published") setView("list");
    onClose();
  };

  return (
    <>
      {inside && current ? (
        page
      ) : (
        <Dialog
          onClose={() => {
            onBack();
            if (!atList) return false;
          }}
          labelledBy="collection-dialog-title"
          className="recipe-add-dialog no-print"
          backdropClassName="recipe-add-dialog__backdrop"
          panelClassName="recipe-add-dialog__panel"
          portal
        >
          {page}
        </Dialog>
      )}
      {current && (editing || view === "published") ? (
        <Dialog onClose={closeEditor} labelledBy="collection-editor-title" className="sheet-scrim" panelClassName="sheet sheet--full" portal>
          <CollectionEditor
            heading="Recipe collection form"
            collection={current}
            justPublished={view === "published"}
            canCollect={canCollect}
            declined={inbox.declined.length}
            onNewLink={newLink}
            initial={{
              title: current.title,
              message: current.message,
              ownerName: current.ownerName,
              coverUrl: current.coverUrl,
            }}
            bookPhotos={photos}
            submitLabel="Save"
            onSubmit={saveChanges}
            onClose={closeEditor}
          />
        </Dialog>
      ) : null}
    </>
  );
}

/**
 * Collecting needs Studio, or a bought book, and this organizer has neither
 * now: the link takes nothing new until they do. What was sent stays, and can
 * still be added or declined.
 */
function PausedNote({ onGetStudio }: { onGetStudio: () => void }) {
  return (
    <div className="rounded-lg border border-line p-cp-3 text-cp-body">
      <p>Your link is paused. Recipes already sent are still here to add.</p>
      <button type="button" className="btn btn-secondary mt-cp-2" onClick={onGetStudio}>
        Get Studio to collect again
      </button>
    </div>
  );
}
