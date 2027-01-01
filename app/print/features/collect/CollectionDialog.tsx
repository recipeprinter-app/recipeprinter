"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { ICON_SIZE, SpinnerIcon, XIcon } from "@/components/icons";
import { CollectionInbox } from "@/app/print/features/collect/CollectionInbox";
import { CollectionRecipeView, SubmissionFacts } from "@/app/print/features/collect/CollectionRecipeView";
import { CollectionEditor } from "@/app/print/features/collect/CollectionEditor";
import { track } from "@/lib/analytics";
import { referringCollectionId } from "@/lib/collectionReferral";
import {
  collectionEmailsOn,
  collectionLookedAt,
  createCollection,
  replaceCollectionLink,
  setCollectionEmails,
  setCollectionStatus,
  updateCollection,
  type CollectionDetails,
  type OrganizerAnswer,
} from "@/lib/collections";
import type { CollectionDraft } from "@/lib/collectionDraft";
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

/** The two sides of a collection's window, what people sent ("list") and its
    form; one sent recipe opened to read; or the form just published, with
    sharing it open. A collection opens on its form while it is being made, and
    on the list every time after (Amelia, 2026-12-31). */
export type CollectionView = "list" | "form" | "published" | { read: string };

export function CollectionDialog({
  projectId,
  draft = null,
  studioPrice,
  onDraft,
  onBeforePublish,
  publishSignal = 0,
  bookTitle,
  bookCoverUrl,
  bookPhotos,
  ownerFirstName,
  collection: live,
  onSaved,
  onChangesSaved,
  loaded,
  failed = false,
  onRetry,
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
  /** The saved cookbook's; null while it isn't saved, when one can be set up. */
  projectId: string | null;
  /** One being set up, as it was left. */
  draft?: { draft: CollectionDraft; photoLost: boolean } | null;
  /** What publishing takes, for someone without it. */
  studioPrice?: string;
  onDraft?: (draft: CollectionDraft) => void;
  /** Gets the cookbook ready to publish from: its plan, then its save. */
  onBeforePublish?: (draft: CollectionDraft) => Promise<string | null>;
  publishSignal?: number;
  bookTitle: string;
  bookCoverUrl: string | null;
  /** The book's recipe photos, offered for the cover. */
  bookPhotos: string[];
  ownerFirstName: string;
  collection: RecipeCollection | null;
  /** Made or edited: shown until the live listener catches up with it. */
  onSaved: (collection: RecipeCollection) => void;
  /** Changes to one already published are saved, all of them: says so, since the
      window stays as it is. */
  onChangesSaved: () => void;
  loaded: boolean;
  /** It couldn't be read: neither set up nor empty, as far as anyone knows. */
  failed?: boolean;
  onRetry?: () => void;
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
  /** One step back: from a recipe to the list, then out of the collection. */
  onBack: () => void;
  /** Closes everything, Add recipes too. */
  onClose: () => void;
}) {
  // Publishing saves the cookbook first, and by then this has its id.
  const latestProject = useRef(projectId);
  latestProject.current = projectId;
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  /** Sent recipes whose note the organizer wants with them. */
  const [withNote, setWithNote] = useState<ReadonlySet<string>>(() => new Set());
  /** Still being made, and looking at where the recipes will be. */
  const [lookingAhead, setLookingAhead] = useState(false);
  /** The link just replaced, until the live listener has the new one: the old
      one is dead by then, so it can't be the one they copy. */
  const [replaced, setReplaced] = useState<{ from: string; to: string } | null>(null);
  const current = live && replaced?.from === live.token ? { ...live, token: replaced.to } : live;

  /** Whether we email them about new recipes. Left out of the form when it
      can't be read: never shown as on or off without knowing. */
  const [emails, setEmails] = useState<{ projectId: string; on: boolean } | null>(null);
  const hasForm = Boolean(live) && canCollect;
  useEffect(() => {
    if (!projectId || !hasForm) return;
    let stale = false;
    collectionEmailsOn(projectId).then(
      (on) => !stale && on !== null && setEmails({ projectId, on }),
      (error) => console.warn("RecipePrinter: could not read a collection's email setting", error),
    );
    return () => {
      stale = true;
    };
  }, [projectId, hasForm]);

  // They can see these, so there is no email to send about them.
  const seeing = live && loaded && view !== "form" && view !== "published" ? inbox.waiting.length : 0;
  useEffect(() => {
    if (seeing > 0 && projectId) void collectionLookedAt(projectId);
  }, [seeing, projectId]);

  async function create(details: CollectionDetails): Promise<string | null> {
    const referredBy = referringCollectionId();
    const savedId = latestProject.current;
    const answer: OrganizerAnswer | null = !savedId ? null : await createCollection(savedId, details, referredBy).catch(() => null);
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
  async function saveChanges(details: CollectionDetails, accepting: boolean, emailMe?: boolean): Promise<string | null> {
    if (!projectId) return "That didn't save. Try again.";
    const answer = await updateCollection(projectId, details).catch(() => null);
    if (answer?.status !== "ok") return "That didn't save. Try again.";
    onSaved(answer.collection);
    if (emailMe !== undefined) {
      if (!(await setCollectionEmails(projectId, emailMe).catch(() => false))) {
        return "Your changes saved, but your email setting didn't. Try again.";
      }
      setEmails({ projectId, on: emailMe });
      track("collection_emails_changed", { collectionId: answer.collection.id, on: emailMe, from: "form" });
    }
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
    // Nothing opens or closes: they stay where they pressed it (Amelia, 2027-01-01).
    onChangesSaved();
    return null;
  }

  async function newLink(): Promise<string | null> {
    if (!current || !projectId) return null;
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

  // A moment, over Add recipes: it stays as it is until the answer comes.
  if (!loaded && !failed) return null;

  if (!current && loaded) {
    return (
      <Dialog onClose={onBack} labelledBy="collection-editor-title" className="sheet-scrim" panelClassName="sheet sheet--full" portal>
        <CollectionEditor
          heading="Collect recipes"
          initial={{
            title: draft?.draft.title ?? bookTitle,
            message: draft?.draft.message ?? DEFAULT_MESSAGE,
            ownerName: draft?.draft.ownerName ?? ownerFirstName,
            coverUrl: isStoredPhoto(bookCoverUrl) ? bookCoverUrl : null,
          }}
          initialCover={draft?.draft.cover}
          notice={draft?.photoLost ? "Your cover photo wasn't kept. Add it again." : null}
          studioPrice={studioPrice}
          onChange={onDraft}
          onBeforeSubmit={onBeforePublish}
          submitSignal={publishSignal}
          bookPhotos={photos}
          submitLabel="Save & publish"
          onSubmit={create}
          onClose={onBack}
          recipes={{
            showing: lookingAhead,
            onShow: setLookingAhead,
            reading: null,
            content: (
              <div className="recipe-add-dialog__body">
                <h3 className="field-label">Recipes to review</h3>
                <p className="text-ink-soft">
                  No recipes yet. Publish your form to get a link to share, and the recipes people send will show up here.
                </p>
              </div>
            ),
          }}
        />
      </Dialog>
    );
  }

  // Added recipes are in the book behind this, so it closes on them, as every
  // other way of adding does (Amelia, 2026-12-28).
  const added = () => {
    setView("list");
    onClose();
  };

  if (!current) {
    return (
      <Dialog
        onClose={onBack}
        labelledBy="collection-dialog-title"
        className="recipe-add-dialog no-print"
        backdropClassName="recipe-add-dialog__backdrop"
        panelClassName="recipe-add-dialog__panel"
        portal
      >
        <header className="recipe-add-dialog__header">
          <h2 id="collection-dialog-title" className="truncate">
            Collected recipes
          </h2>
          <button type="button" className="recipe-add-dialog__close icon-close-btn" onClick={onBack} aria-label="Close">
            <XIcon size={ICON_SIZE.md} />
          </button>
        </header>
        <div className="recipe-add-dialog__body"><NotLoaded onRetry={onRetry} /></div>
      </Dialog>
    );
  }

  const reading = typeof view === "object" ? inbox.waiting.find((s) => s.id === view.read) : undefined;
  const approve = (submission: CollectionSubmission) =>
    onApprove(submission, { includeNote: withNote.has(submission.id) });
  // Just published, leaving goes back to the book with nothing left open over it.
  const leave = view === "published" ? onClose : onBack;

  const recipes = reading ? (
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
        <NotLoaded onRetry={onRetry} />
      ) : !loaded ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-cp-5">
          {!canCollect ? <PausedNote waiting={inbox.waiting.length > 0} onGetStudio={() => getStudio("reopen")} /> : null}
          <CollectionInbox
            collection={current}
            canCollect={canCollect}
            inbox={inbox}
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
  );

  return (
    <Dialog
      onClose={() => {
        leave();
        if (reading) return false;
      }}
      labelledBy="collection-editor-title"
      className="sheet-scrim"
      panelClassName="sheet sheet--full"
      portal
    >
      <CollectionEditor
        heading={canCollect ? "Recipe collection" : "Collected recipes"}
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
        emails={emails?.projectId === projectId ? emails.on : null}
        onClose={leave}
        recipes={{
          showing: view !== "form" && view !== "published",
          onShow: (show) => setView(show ? "list" : "form"),
          reading: reading ? { title: reading.recipe.title, facts: <SubmissionFacts submission={reading} /> } : null,
          content: recipes,
        }}
      />
    </Dialog>
  );
}

function Loading() {
  return (
    <div className="grid place-items-center py-cp-7" role="status" aria-label="Loading">
      <SpinnerIcon size={ICON_SIZE.lg} />
    </div>
  );
}

function NotLoaded({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-cp-3">
      <p role="alert" className="text-cp-body">
        We couldn&apos;t load your collected recipes. Check your connection and try again.
      </p>
      <button type="button" className="btn btn-secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/**
 * Collecting needs Studio, or a bought book, and this organizer has neither
 * now: the link takes nothing new until they do. What was sent stays, and can
 * still be added or declined.
 */
function PausedNote({ waiting, onGetStudio }: { waiting: boolean; onGetStudio: () => void }) {
  return (
    <div className="rounded-lg border border-line p-cp-3 text-cp-body">
      <p>{waiting ? "Your link is paused. You can still add the recipes people already sent." : "Your link is paused."}</p>
      <button type="button" className="btn btn-secondary mt-cp-2" onClick={onGetStudio}>
        Get Studio to collect again
      </button>
    </div>
  );
}
