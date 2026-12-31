"use client";

import { useCallback, useEffect, useState } from "react";
import { ContributorFlow } from "@/app/c/ContributorFlow";
import { CoverPhotoField } from "@/app/print/features/collect/CoverPhotoField";
import { ShareCollectionDialog } from "@/app/print/features/collect/ShareCollectionDialog";
import { SegmentedControl, Switch } from "@/components/Controls";
import { cropStyle, PHOTO_ASPECT, type CroppedPhoto } from "@/components/PhotoField";
import { ProBadge } from "@/components/ProBadge";
import { ArrowLeftIcon, ICON_SIZE, ShareIcon, SpinnerIcon } from "@/components/icons";
import { collectionFull, type RecipeCollection } from "@/lib/book/collection";
import type { CollectionDetails } from "@/lib/collections";
import { FULL_PHOTO, isCropped } from "@/lib/coverPhoto";

/**
 * A collection's page, being made: its words and photo on one side, the page
 * people will open on the other, changing as they type (Amelia, 2026-12-28).
 * The same editor makes a collection and changes one later. The preview is
 * the contributor's own page (app/c/ContributorFlow), so it can't drift from
 * it. A phone has room for one side at a time, so it switches between them.
 */
export function CollectionEditor({
  heading,
  collection,
  justPublished = false,
  canCollect = true,
  declined = 0,
  onNewLink,
  initial,
  bookPhotos,
  submitLabel,
  onSubmit,
  onClose,
}: {
  heading: string;
  /** The one being changed, which the header shares; absent while it is being made. */
  collection?: RecipeCollection;
  /** Made a moment ago: opens on sharing it, the next thing to do. */
  justPublished?: boolean;
  canCollect?: boolean;
  /** How many sent recipes were declined: each gave its place back. */
  declined?: number;
  /** Replaces the link; answers with what to tell them when it didn't, or null. */
  onNewLink?: () => Promise<string | null>;
  initial: CollectionDetails;
  bookPhotos: string[];
  submitLabel: string;
  /** Saves it; answers with what to tell them when it didn't, or null. */
  onSubmit: (details: CollectionDetails, accepting: boolean) => Promise<string | null>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [ownerName, setOwnerName] = useState(initial.ownerName);
  const [message, setMessage] = useState(initial.message);
  const [cover, setCover] = useState<CroppedPhoto>({ url: initial.coverUrl, crop: FULL_PHOTO });
  // Paused (no plan) takes nothing, so it reads as off.
  const [accepting, setAccepting] = useState(canCollect && collection?.status !== "closed");
  const full = Boolean(collection && collectionFull(collection, declined));
  const [side, setSide] = useState<"edit" | "preview">("edit");
  const [sharing, setSharing] = useState(false);
  // Once the editor is up, not with it: opened together, this one goes under
  // the editor in the browser's history, and Back closes the wrong one.
  useEffect(() => {
    if (justPublished) setSharing(true);
  }, [justPublished]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only to look at: nothing in it takes focus or a press. React 18 doesn't
  // pass `inert` through as a prop.
  const previewRef = useCallback((node: HTMLDivElement | null) => {
    node?.toggleAttribute("inert", true);
  }, []);

  /** The cover as the link keeps it: one stored photo, already cropped. */
  async function storedCover(): Promise<string | null> {
    if (!cover.url) return null;
    const { materializeDataUrl, storeCroppedPhoto } = await import("@/lib/photoStorage");
    if (isCropped(cover.crop)) return storeCroppedPhoto(cover.url, PHOTO_ASPECT, cover.crop);
    return (await materializeDataUrl(cover.url)) ?? null;
  }

  async function submit() {
    setBusy(true);
    setError(null);
    let failure: string | null;
    try {
      const coverUrl = await storedCover();
      failure = await onSubmit({ title, ownerName, message, coverUrl }, accepting);
    } catch (coverError) {
      console.warn("RecipePrinter: collection cover did not save", coverError);
      failure = "Your cover photo didn't save. Try again, or choose another one.";
    }
    setBusy(false);
    if (failure) {
      setError(failure);
      setSide("edit");
    }
  }

  return (
    <>
      <header className="flex flex-shrink-0 items-center gap-cp-3 border-b border-line px-cp-4 py-cp-2">
        <button type="button" className="icon-close-btn -mx-cp-2 shrink-0" onClick={onClose} aria-label="Back">
          <ArrowLeftIcon size={ICON_SIZE.md} />
        </button>
        <h2 id="collection-editor-title" className="min-w-0 flex-1 truncate text-cp-h2 font-bold">
          {heading}
        </h2>
        {collection ? (
          // The icon alone on a phone, where the word would cut the title short.
          <button
            type="button"
            className="btn btn-secondary btn-compact shrink-0"
            aria-label="Share"
            onClick={() => setSharing(true)}
          >
            <ShareIcon size={ICON_SIZE.md} />
            <span className="hidden sm:inline">Share</span>
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-primary btn-compact shrink-0"
          disabled={busy || !title.trim()}
          onClick={() => void submit()}
        >
          {busy ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
          {submitLabel}
        </button>
      </header>
      <div className="flex-shrink-0 px-cp-5 py-cp-3 md:hidden">
        <SegmentedControl
          label="Show"
          value={side}
          onChange={setSide}
          options={[
            { id: "edit", label: "Edit" },
            { id: "preview", label: "Preview" },
          ]}
        />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] md:grid-cols-[min(400px,45%)_minmax(0,1fr)]">
        <div className={`col-start-1 row-start-1 overflow-y-auto p-cp-5 pt-cp-3 md:pt-cp-5 ${side === "edit" ? "" : "hidden"} md:block`}>
          <div className="flex flex-col gap-cp-5">
            {error ? (
              <p role="alert" className="field-error">
                {error}
              </p>
            ) : null}
            {collection ? (
              <label className="flex cursor-pointer items-center justify-between gap-cp-3 rounded bg-[var(--cp-surface-muted)] px-cp-4 py-cp-3">
                <span className="flex items-center gap-cp-2 text-cp-body font-bold">
                  Accepting recipes
                  {canCollect ? null : (
                    <ProBadge variant="inline" plan="studio" tooltip="Collecting recipes is part of Studio" />
                  )}
                </span>
                <Switch label="Accepting recipes" checked={accepting} disabled={busy} onChange={setAccepting} />
              </label>
            ) : null}
            <CoverPhotoField value={cover} images={bookPhotos} onChange={setCover} />
            <div>
              <label className="field-label" htmlFor="collection-title">
                Title
              </label>
              <input
                id="collection-title"
                className="field"
                value={title}
                maxLength={200}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="collection-message">
                Message
              </label>
              <textarea
                id="collection-message"
                className="field"
                rows={5}
                maxLength={1000}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="collection-owner">
                Your name, as people will see it
              </label>
              <input
                id="collection-owner"
                className="field"
                value={ownerName}
                maxLength={60}
                onChange={(event) => setOwnerName(event.target.value)}
              />
            </div>
          </div>
        </div>
        <div
          className={`col-start-1 row-start-1 min-h-0 flex-col bg-[var(--cp-surface-muted)] md:col-start-2 md:flex ${
            side === "preview" ? "flex" : "hidden"
          }`}
          role="group"
          aria-label="Preview"
        >
          <div className={`min-h-0 flex-1 overflow-y-auto sm:bg-transparent ${accepting && !full ? "bg-card" : "bg-page"}`}>
            <div ref={previewRef} className="flex min-h-full flex-col">
              <ContributorFlow
                token=""
                link={{ collectionId: "", title, message, ownerName, coverUrl: cover.url, status: "open" }}
                preview={{ coverStyle: cropStyle(cover.crop), state: accepting ? (full ? "full" : "open") : "closed" }}
              />
            </div>
          </div>
        </div>
      </div>
      {collection && sharing ? (
        <ShareCollectionDialog
          collection={collection}
          published={justPublished}
          paused={!canCollect || collection.status === "closed"}
          // Nobody has the first link yet, and a new one takes a plan.
          onNewLink={justPublished || !canCollect ? undefined : onNewLink}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </>
  );
}
