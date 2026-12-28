"use client";

import { useState, type CSSProperties } from "react";
import { ImagePicker } from "@/components/ImagePicker";
import type { PhotoCrop } from "@/components/PhotoCropEditor";
import { FULL_PHOTO, isCropped } from "@/lib/coverPhoto";

/** The shape the cover shows at on the contributor's page (app/c/ContributorFlow). */
export const COVER_ASPECT = 3 / 2;

export interface CoverPhoto {
  url: string | null;
  crop: PhotoCrop;
}

/** How a cropped cover draws in its frame, before the crop is made into it. */
export function coverCropStyle(crop: PhotoCrop): CSSProperties | undefined {
  if (!isCropped(crop)) return undefined;
  const point = `${crop.focusX}% ${crop.focusY}%`;
  return { objectPosition: point, transform: `scale(${crop.zoom})`, transformOrigin: point };
}

/**
 * A collection's cover photo, chosen, cropped and removed in the app's own
 * photo dialog (`ImagePicker`), like every other photo in a book. The link
 * keeps one address and no crop, so the crop is made into the photo when the
 * link is (`storeCroppedPhoto`).
 */
export function CoverPhotoField({
  value,
  images,
  onChange,
}: {
  value: CoverPhoto;
  images: string[];
  onChange: (next: CoverPhoto) => void;
}) {
  const [openSignal, setOpenSignal] = useState<number | undefined>(undefined);
  const { url, crop } = value;
  const openPicker = () => setOpenSignal(Date.now());

  return (
    <div>
      <span className="field-label">Cover photo (optional)</span>
      <div className="flex items-center gap-cp-3">
        {url ? (
          <button
            type="button"
            className="h-16 w-24 flex-shrink-0 overflow-hidden rounded-md border border-line"
            onClick={openPicker}
            aria-label="Change cover photo"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt=""
              className="h-full w-full object-cover"
              style={coverCropStyle(crop)}
            />
          </button>
        ) : null}
        <button type="button" className="btn btn-secondary" onClick={openPicker}>
          {url ? "Change photo" : "Add a photo"}
        </button>
      </div>
      <ImagePicker
        hideTrigger
        title="Cover photo"
        current={url ?? undefined}
        images={images}
        // A crop belongs to the photo it was made on.
        onSelect={(next) => onChange({ url: next ?? null, crop: next === url ? crop : FULL_PHOTO })}
        crop={url ? { aspect: COVER_ASPECT, value: crop, onChange: (next) => onChange({ url, crop: next }) } : undefined}
        openSignal={openSignal}
        onOpenSignalConsumed={() => setOpenSignal(undefined)}
      />
    </div>
  );
}
