"use client";

import dynamic from "next/dynamic";
import { useState, type CSSProperties, type ReactNode } from "react";
import { IconButton } from "@/components/Controls";
import { ICON_SIZE, TrashIcon } from "@/components/icons";
import type { PhotoCrop } from "@/components/PhotoCropEditor";
import { FULL_PHOTO, isCropped } from "@/lib/coverPhoto";

// Loaded when it is first opened: most contributors never add a photo.
const ImagePicker = dynamic(() => import("@/components/ImagePicker").then((module) => module.ImagePicker), { ssr: false });

export interface CroppedPhoto {
  url: string | null;
  crop: PhotoCrop;
}

/** The shape these photos show at, width over height. */
export const PHOTO_ASPECT = 3 / 2;

/** How a cropped photo draws in its frame, before the crop is made into it. */
export function cropStyle(crop: PhotoCrop): CSSProperties | undefined {
  if (!isCropped(crop)) return undefined;
  const point = `${crop.focusX}% ${crop.focusY}%`;
  return { objectPosition: point, transform: `scale(${crop.zoom})`, transformOrigin: point };
}

/**
 * One photo, chosen, cropped and removed in the app's own photo dialog
 * (`ImagePicker`), like every other photo in a book: a collection's cover, and
 * a contributor's picture of their dish. For places that keep the photo and
 * not its crop, so whoever saves it makes the crop into it.
 */
export function PhotoField({
  name,
  value,
  images = [],
  onChange,
  store,
  disabled = false,
  empty,
}: {
  /** "Cover photo": the dialog's title, and what its buttons are said to act on. */
  name: string;
  value: CroppedPhoto;
  /** Photos to offer besides an upload. */
  images?: string[];
  onChange: (next: CroppedPhoto) => void;
  /** Keeps a chosen file, for a place the usual one isn't right (ImagePicker). */
  store?: (file: File) => Promise<string>;
  disabled?: boolean;
  /** What opens the dialog while there is no photo. */
  empty: (open: () => void) => ReactNode;
}) {
  const [asked, setAsked] = useState(false);
  const [openSignal, setOpenSignal] = useState<number | undefined>(undefined);
  const { url, crop } = value;
  const openPicker = () => {
    setAsked(true);
    setOpenSignal(Date.now());
  };
  const said = name.toLowerCase();

  return (
    <>
      {url ? (
        <div className="flex items-center gap-cp-3 overflow-hidden rounded border border-line bg-card pr-cp-2">
          <button
            type="button"
            className="h-20 w-[120px] flex-shrink-0 overflow-hidden"
            disabled={disabled}
            onClick={openPicker}
            aria-label={`Edit ${said}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="h-full w-full object-cover" style={cropStyle(crop)} />
          </button>
          <button
            type="button"
            className="min-h-[44px] text-cp-body font-semibold underline"
            disabled={disabled}
            onClick={openPicker}
          >
            Edit photo
          </button>
          <IconButton
            tone="danger"
            className="ml-auto border-transparent"
            aria-label={`Remove ${said}`}
            disabled={disabled}
            onClick={() => onChange({ url: null, crop: FULL_PHOTO })}
          >
            <TrashIcon size={ICON_SIZE.md} />
          </IconButton>
        </div>
      ) : (
        empty(openPicker)
      )}
      {asked ? (
        <ImagePicker
          hideTrigger
          title={name}
          current={url ?? undefined}
          images={images}
          // A crop belongs to the photo it was made on.
          onSelect={(next) => onChange({ url: next ?? null, crop: next === url ? crop : FULL_PHOTO })}
          crop={url ? { aspect: PHOTO_ASPECT, value: crop, onChange: (next) => onChange({ url, crop: next }) } : undefined}
          store={store}
          openSignal={openSignal}
          onOpenSignalConsumed={() => setOpenSignal(undefined)}
        />
      ) : null}
    </>
  );
}
