"use client";

import { useEffect, useState } from "react";
import { Switch } from "@/components/Controls";
import { Dialog } from "@/components/Dialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  ICON_SIZE,
  LinkIcon,
  PencilIcon,
  QrCodeIcon,
  SpinnerIcon,
  XIcon,
} from "@/components/icons";
import { CollectionInbox } from "@/app/print/features/collect/CollectionInbox";
import { CollectionRecipeView, submissionFacts } from "@/app/print/features/collect/CollectionRecipeView";
import { CollectionEditor } from "@/app/print/features/collect/CollectionEditor";
import { track } from "@/lib/analytics";
import { referringCollectionId } from "@/lib/collectionReferral";
import {
  collectionUrl,
  createCollection,
  regenerateCollectionLink,
  setCollectionStatus,
  updateCollection,
  type CollectionDetails,
  type OrganizerAnswer,
} from "@/lib/collections";
import { opensShareSheet, shareLink } from "@/lib/shareLink";
import type { ApproveOutcome, CollectionSubmission, Inbox, RecipeCollection } from "@/lib/book/collection";

/**
 * "Collect recipes": set up a cookbook's collection, share its link, and work
 * through what people send in. Collecting is Studio's, or a bought book's
 * (`collect_recipes`): without it, a collection already made is paused. Its
 * link takes nothing new, and what was sent can still be added or declined.
 * CookPilot's callable checks the same thing on every call that needs it.
 */

const DEFAULT_MESSAGE =
  "I'm putting together a cookbook and I'd love to include your recipe. A photo of the card, a link or typed out, any way works.";

const STORAGE_HOSTS = ["firebasestorage.googleapis.com", "storage.googleapis.com"];
function isStoredPhoto(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    return STORAGE_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** The list, the link, or one sent recipe opened to read. */
export type CollectionView = "list" | "share" | { read: string };

export function CollectionDialog({
  projectId,
  bookTitle,
  bookCoverUrl,
  bookPhotos,
  ownerFirstName,
  collection: current,
  onSaved,
  loaded,
  inside,
  view,
  setView,
  inbox,
  canCollect,
  getStudio,
  onApprove,
  onSetStatus,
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
  /** Drawn as a page of the Add recipes window, not a window of its own. */
  inside: boolean;
  view: CollectionView;
  setView: (view: CollectionView) => void;
  inbox: Inbox;
  /** The organizer holds `collect_recipes` here. */
  canCollect: boolean;
  /** Opens the Studio upgrade, for collecting again. */
  getStudio: (action: "create" | "reopen" | "regenerate") => void;
  onApprove: (submission: CollectionSubmission, options: { includeNote: boolean }) => Promise<ApproveOutcome>;
  onSetStatus: (submissionId: string, status: "pending" | "declined") => Promise<void>;
  /** One step back: to the list, then out of the collection. */
  onBack: () => void;
  /** The X: closes everything. */
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  /** Sent recipes whose note the organizer wants with them. */
  const [withNote, setWithNote] = useState<ReadonlySet<string>>(() => new Set());
  const [editing, setEditing] = useState(false);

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
    setView("share");
    return null;
  }

  async function saveChanges(details: CollectionDetails): Promise<string | null> {
    const answer = await updateCollection(projectId, details).catch(() => null);
    if (answer?.status !== "ok") return "That didn't save. Try again.";
    onSaved(answer.collection);
    setEditing(false);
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
            submitLabel="Make the link"
            onSubmit={create}
            onClose={onBack}
          />
        </Dialog>
      );
    }
    // A moment, over Add recipes: it stays as it is until the answer comes.
    if (inside) return null;
  }

  const reading = typeof view === "object" ? inbox.waiting.find((s) => s.id === view.read) : undefined;
  const atList = view === "list" || (view !== "share" && !reading);
  const heading = atList ? "Your recipe collection" : reading ? reading.recipe.title : "Share your collection";
  const approve = (submission: CollectionSubmission) =>
    onApprove(submission, { includeNote: withNote.has(submission.id) });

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
              {heading}
            </h2>
            {reading ? <p className="mt-cp-1 text-cp-caption text-ink-soft">{submissionFacts(reading)}</p> : null}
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
          onDecline={(s) => onSetStatus(s.id, "declined")}
          onDone={onBack}
        />
      ) : (
        <div className="recipe-add-dialog__body">
          {!current ? (
            <div className="grid place-items-center py-cp-7" role="status" aria-label="Loading">
              <SpinnerIcon size={ICON_SIZE.lg} />
            </div>
          ) : view === "share" ? (
            <ShareView collection={current} canCollect={canCollect} getStudio={getStudio} />
          ) : (
            <div className="flex flex-col gap-cp-5">
              <div className="grid grid-cols-2 gap-cp-2 border-b border-line pb-cp-5">
                <button type="button" className="btn btn-secondary" onClick={() => setView("share")}>
                  <LinkIcon size={ICON_SIZE.md} />
                  Share link
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
                  <PencilIcon size={ICON_SIZE.md} />
                  Edit page
                </button>
              </div>
              {!canCollect && current.status === "open" ? <PausedNote onGetStudio={() => getStudio("reopen")} /> : null}
              <CollectionInbox
                inbox={inbox}
                selected={selected}
                onSelect={setSelected}
                onOpen={(s) => setView({ read: s.id })}
                onApprove={approve}
                onRestore={(s) => onSetStatus(s.id, "pending")}
              />
            </div>
          )}
        </div>
      )}
    </>
  );

  // Closing the editor goes back to the list, not out of the collection.
  const closeEditor = (): false => {
    setEditing(false);
    return false;
  };

  return (
    <>
      {inside ? (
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
      {current && editing ? (
        <Dialog onClose={closeEditor} labelledBy="collection-editor-title" className="sheet-scrim" panelClassName="sheet sheet--full" portal>
          <CollectionEditor
            heading="Edit collection page"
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

function ShareView({
  collection,
  canCollect,
  getStudio,
}: {
  collection: RecipeCollection;
  canCollect: boolean;
  getStudio: (action: "reopen" | "regenerate") => void;
}) {
  const url = collectionUrl(collection.token);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"status" | "regenerate" | "qr" | null>(null);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = collection.status === "open";
  const paused = open && !canCollect;
  const accepting = open && !paused;
  const sheet = opensShareSheet();
  // What the switch was just set to, until the live collection says the same.
  const [wanted, setWanted] = useState<boolean | null>(null);
  useEffect(() => setWanted(null), [open]);

  async function share() {
    const method = await shareLink(url, `Add a recipe to ${collection.title}`);
    if (!method) return;
    track("collection_shared", { collectionId: collection.id, method });
    if (method === "copy") {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  async function downloadQr() {
    setBusy("qr");
    try {
      const dataUrl = await collectionQrPng(url);
      const anchor = document.createElement("a");
      anchor.href = dataUrl;
      anchor.download = `${collection.title.replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-") || "recipes"}-qr.png`;
      anchor.click();
      track("collection_shared", { collectionId: collection.id, method: "qr" });
    } catch {
      setError("The QR code didn't download. Try again.");
    }
    setBusy(null);
  }

  async function toggleOpen() {
    setBusy("status");
    setWanted(!open);
    setError(null);
    const answer = await setCollectionStatus(collection.projectId, open ? "closed" : "open").catch(() => null);
    if (answer?.status !== "ok") setWanted(null);
    if (answer?.status === "needs_plan") getStudio("reopen");
    else if (answer?.status !== "ok") setError("That didn't save. Try again.");
    setBusy(null);
  }

  async function regenerate() {
    setBusy("regenerate");
    setError(null);
    const answer = await regenerateCollectionLink(collection.projectId).catch(() => null);
    if (answer?.status === "needs_plan") getStudio("regenerate");
    else if (answer?.status !== "ok") setError("We couldn't make a new link. Try again.");
    setBusy(null);
    setConfirmRegenerate(false);
  }

  return (
    <div className="flex flex-col gap-cp-5">
      <div className="flex flex-col gap-cp-3">
        <p className="text-cp-caption text-ink-soft">
          {(wanted ?? accepting) ? "Anyone with your link can send you recipes." : "Your link isn't taking recipes right now."}
        </p>
        {/* One box: the link, and the button that takes it. */}
        <div className="flex items-center gap-cp-2 rounded bg-page p-cp-2 pl-cp-4">
          <input
            className="min-w-0 flex-1 truncate bg-transparent text-cp-body text-ink outline-none"
            readOnly
            value={url.replace(/^https?:\/\//, "")}
            onFocus={(event) => event.target.select()}
            aria-label="Your link"
          />
          <button type="button" className="btn btn-primary shrink-0" onClick={() => void share()}>
            {copied ? <CheckIcon size={ICON_SIZE.md} /> : sheet ? <LinkIcon size={ICON_SIZE.md} /> : <CopyIcon size={ICON_SIZE.md} />}
            {copied ? "Copied" : sheet ? "Share link" : "Copy link"}
          </button>
        </div>
        <button
          type="button"
          className="btn-ghost -ml-cp-3 self-start !text-brand-ink"
          disabled={busy === "qr"}
          onClick={() => void downloadQr()}
        >
          {busy === "qr" ? <SpinnerIcon size={ICON_SIZE.md} /> : <QrCodeIcon size={ICON_SIZE.md} />}
          Download QR code
        </button>
      </div>
      {error ? (
        <p role="alert" className="field-error mt-0">
          {error}
        </p>
      ) : null}
      <div className="border-t border-line pt-cp-4">
        <label className="flex cursor-pointer items-center justify-between gap-cp-3">
          <span className="text-cp-body font-bold">Accepting recipes</span>
          <Switch
            label="Accepting recipes"
            checked={wanted ?? accepting}
            disabled={Boolean(busy)}
            onChange={() => (paused ? getStudio("reopen") : void toggleOpen())}
          />
        </label>
        {paused ? (
          <p className="mt-cp-1 text-cp-caption text-ink-soft">
            <button type="button" className="font-bold text-brand-ink underline underline-offset-2" onClick={() => getStudio("reopen")}>
              Get Studio to collect again
            </button>
          </p>
        ) : null}
        <button
          type="button"
          className="btn-ghost -ml-cp-3 mt-cp-1"
          disabled={Boolean(busy)}
          onClick={() => setConfirmRegenerate(true)}
        >
          Generate a new link
        </button>
      </div>
      <ConfirmDialog
        open={confirmRegenerate}
        title="Generate a new link?"
        description="The link you've shared will stop working. Recipes already sent stay here."
        confirmLabel="Generate link"
        tone="primary"
        busy={busy === "regenerate"}
        onCancel={() => setConfirmRegenerate(false)}
        onConfirm={() => void regenerate()}
      />
    </div>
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

/**
 * The link as a QR code image to print: a PNG, so any phone or printer opens
 * it, drawn from the same QR library the gift card uses (qrcode-generator),
 * with the white margin a scanner needs.
 */
async function collectionQrPng(url: string): Promise<string> {
  const { default: qrcode } = await import("qrcode-generator");
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const modules = qr.getModuleCount();
  const margin = 4;
  const cell = Math.max(1, Math.floor(1024 / (modules + margin * 2)));
  const size = cell * (modules + margin * 2);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#000000";
  for (let row = 0; row < modules; row += 1) {
    for (let col = 0; col < modules; col += 1) {
      if (qr.isDark(row, col)) context.fillRect((col + margin) * cell, (row + margin) * cell, cell, cell);
    }
  }
  return canvas.toDataURL("image/png");
}
