"use client";

import { useState, type CSSProperties } from "react";
import { IconButton } from "@/components/Controls";
import { ICON_SIZE, ImageIcon, TrashIcon } from "@/components/icons";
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
      {url ? (
        <div className="flex items-center gap-cp-3 overflow-hidden rounded border border-line bg-card pr-cp-2">
          <button
            type="button"
            className="h-20 w-[120px] flex-shrink-0 overflow-hidden"
            onClick={openPicker}
            aria-label="Edit cover photo"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="h-full w-full object-cover" style={coverCropStyle(crop)} />
          </button>
          <button type="button" className="min-h-[44px] text-cp-body font-semibold underline" onClick={openPicker}>
            Edit photo
          </button>
          <IconButton
            tone="danger"
            className="ml-auto border-transparent"
            aria-label="Remove cover photo"
            onClick={() => onChange({ url: null, crop: FULL_PHOTO })}
          >
            <TrashIcon size={ICON_SIZE.md} />
          </IconButton>
        </div>
      ) : (
        <button
          type="button"
          className="flex h-20 w-full items-center justify-center gap-cp-2 rounded border border-dashed border-line-strong text-cp-body font-semibold"
          onClick={openPicker}
        >
          <ImageIcon size={ICON_SIZE.md} />
          Add a photo
        </button>
      )}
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
