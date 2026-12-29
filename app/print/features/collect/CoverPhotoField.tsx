"use client";

import { ICON_SIZE, ImageIcon } from "@/components/icons";
import { PhotoField, type CroppedPhoto } from "@/components/PhotoField";

/**
 * A collection's cover photo. The link keeps one address and no crop, so the
 * crop is made into the photo when the link is (`storeCroppedPhoto`).
 */
export function CoverPhotoField({
  value,
  images,
  onChange,
}: {
  value: CroppedPhoto;
  images: string[];
  onChange: (next: CroppedPhoto) => void;
}) {
  return (
    <div>
      <span className="field-label">Cover photo (optional)</span>
      <PhotoField
        name="Cover photo"
        value={value}
        images={images}
        onChange={onChange}
        empty={(open) => (
          <button
            type="button"
            className="flex h-20 w-full items-center justify-center gap-cp-2 rounded border border-dashed border-line-strong text-cp-body font-semibold"
            onClick={open}
          >
            <ImageIcon size={ICON_SIZE.md} />
            Add a photo
          </button>
        )}
      />
    </div>
  );
}
