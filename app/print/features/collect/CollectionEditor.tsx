"use client";

import { useCallback, useState } from "react";
import { ContributorFlow } from "@/app/c/ContributorFlow";
import { COVER_ASPECT, CoverPhotoField, coverCropStyle, type CoverPhoto } from "@/app/print/features/collect/CoverPhotoField";
import { CollectionLinkBox } from "@/app/print/features/collect/CollectionLinkBox";
import { SegmentedControl, Switch } from "@/components/Controls";
import { ProBadge } from "@/components/ProBadge";
import { ArrowLeftIcon, ExternalIcon, ICON_SIZE, SpinnerIcon } from "@/components/icons";
import type { RecipeCollection } from "@/lib/book/collection";
import { collectionUrl, type CollectionDetails } from "@/lib/collections";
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
  canCollect = true,
  initial,
  bookPhotos,
  submitLabel,
  onSubmit,
  onClose,
}: {
  heading: string;
  /** The one being changed; absent while it is being made. */
  collection?: RecipeCollection;
  canCollect?: boolean;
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
  const [cover, setCover] = useState<CoverPhoto>({ url: initial.coverUrl, crop: FULL_PHOTO });
  // Paused (no plan) takes nothing, so it reads as off.
  const [accepting, setAccepting] = useState(canCollect && collection?.status !== "closed");
  const full = Boolean(collection && collection.submissionCount >= collection.maxSubmissions);
  const [side, setSide] = useState<"edit" | "preview">("edit");
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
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
    if (isCropped(cover.crop)) return storeCroppedPhoto(cover.url, COVER_ASPECT, cover.crop);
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
      <header className="grid flex-shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-cp-3 px-cp-4 py-cp-2">
        <button type="button" className="icon-close-btn -ml-cp-2" onClick={onClose} aria-label="Back">
          <ArrowLeftIcon size={ICON_SIZE.md} />
        </button>
        <h2 id="collection-editor-title" className="min-w-0 truncate text-center text-cp-body font-bold">
          {heading}
        </h2>
        <button
          type="button"
          className="btn btn-primary btn-compact justify-self-end"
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
              <div>
                <div className="mb-cp-2 flex items-baseline justify-between gap-cp-3">
                  <h3 className="field-label mb-0">Your link</h3>
                  <a
                    className="text-action inline-flex items-center gap-cp-1"
                    href={collectionUrl(collection.token)}
                    target="_blank"
                    rel="noopener"
                  >
                    Open page
                    <ExternalIcon size={ICON_SIZE.sm} />
                  </a>
                </div>
                <CollectionLinkBox collection={collection} />
              </div>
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
            {collection ? (
              <label className="flex cursor-pointer items-center justify-between gap-cp-3">
                <span className="field-label mb-0 flex items-center gap-cp-2">
                  Accepting recipes
                  {canCollect ? null : (
                    <ProBadge variant="inline" plan="studio" tooltip="Collecting recipes is part of Studio" />
                  )}
                </span>
                <Switch label="Accepting recipes" checked={accepting} disabled={busy} onChange={setAccepting} />
              </label>
            ) : null}
          </div>
        </div>
        <div
          className={`col-start-1 row-start-1 min-h-0 flex-col bg-[var(--cp-surface-muted)] md:col-start-2 md:flex ${
            side === "preview" ? "flex" : "hidden"
          }`}
          role="group"
          aria-label="Preview"
        >
          {/* Above what scrolls, so the size can be switched from anywhere on the page. */}
          <div className="hidden flex-shrink-0 justify-center py-cp-3 md:flex">
            <SegmentedControl
              label="Preview size"
              value={device}
              onChange={setDevice}
              options={[
                { id: "mobile", label: "Mobile" },
                { id: "desktop", label: "Desktop" },
              ]}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div ref={previewRef} className={`mx-auto ${device === "mobile" ? "max-w-[390px]" : ""}`}>
              <ContributorFlow
                token=""
                link={{ collectionId: "", title, message, ownerName, coverUrl: cover.url, status: "open" }}
                preview={{ coverStyle: coverCropStyle(cover.crop), state: accepting ? (full ? "full" : "open") : "closed" }}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
