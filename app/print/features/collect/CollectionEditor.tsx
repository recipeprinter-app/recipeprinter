"use client";

import { useCallback, useState } from "react";
import { ContributorFlow } from "@/app/c/ContributorFlow";
import { COVER_ASPECT, CoverPhotoField, coverCropStyle, type CoverPhoto } from "@/app/print/features/collect/CoverPhotoField";
import { SegmentedControl } from "@/components/Controls";
import { ICON_SIZE, SpinnerIcon, XIcon } from "@/components/icons";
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
  initial,
  bookPhotos,
  submitLabel,
  onSubmit,
  onClose,
}: {
  heading: string;
  initial: CollectionDetails;
  bookPhotos: string[];
  submitLabel: string;
  /** Saves it; answers with what to tell them when it didn't, or null. */
  onSubmit: (details: CollectionDetails) => Promise<string | null>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [ownerName, setOwnerName] = useState(initial.ownerName);
  const [message, setMessage] = useState(initial.message);
  const [cover, setCover] = useState<CoverPhoto>({ url: initial.coverUrl, crop: FULL_PHOTO });
  const [side, setSide] = useState<"edit" | "preview">("edit");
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
      failure = await onSubmit({ title, ownerName, message, coverUrl });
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
      <header className="flex flex-shrink-0 items-center justify-between gap-cp-3 border-b border-line px-cp-5 py-cp-3">
        <h2 id="collection-dialog-title" className="text-cp-dialog-title font-bold tracking-tight">
          {heading}
        </h2>
        <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
          <XIcon size={ICON_SIZE.md} />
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
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_auto] md:grid-cols-[400px_minmax(0,1fr)]">
        <div className={`col-start-1 row-start-1 overflow-y-auto p-cp-5 pt-cp-3 md:pt-cp-5 ${side === "edit" ? "" : "hidden"} md:block`}>
          <div className="flex flex-col gap-cp-4">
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
        <div className="col-start-1 row-start-2 px-cp-5 pb-[max(var(--cp-space-4),env(safe-area-inset-bottom))] pt-cp-3">
          {error ? (
            <p role="alert" className="field-error mb-cp-3">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary w-full"
            disabled={busy || !title.trim()}
            onClick={() => void submit()}
          >
            {busy ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
            {submitLabel}
          </button>
        </div>
        <div
          className={`col-start-1 row-start-1 overflow-y-auto border-line bg-page md:col-start-2 md:row-span-2 md:block md:border-l ${
            side === "preview" ? "" : "hidden"
          }`}
          role="group"
          aria-label="Preview"
        >
          <div ref={previewRef}>
            <ContributorFlow
              token=""
              link={{ collectionId: "", title, message, ownerName, coverUrl: cover.url, status: "open" }}
              preview={{ coverStyle: coverCropStyle(cover.crop) }}
            />
          </div>
        </div>
      </div>
    </>
  );
}
