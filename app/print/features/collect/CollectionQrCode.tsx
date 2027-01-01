"use client";

import { useEffect, useState } from "react";
import { ICON_SIZE, SpinnerIcon, XIcon } from "@/components/icons";
import { track } from "@/lib/analytics";
import type { RecipeCollection } from "@/lib/book/collection";
import { collectionUrl } from "@/lib/collections";
import { qrPng } from "@/lib/qrImage";

/**
 * The link as a QR code, for a shower invitation or a card on the table
 * (Amelia, 2027-01-01). It holds the same link and nothing else: nothing is
 * added to tell a scan from a press.
 */
export function CollectionQrCode({ collection, titleId, onClose }: { collection: RecipeCollection; titleId: string; onClose: () => void }) {
  const url = collectionUrl(collection.token);
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stale = false;
    setFailed(false);
    qrPng(url).then(
      (made) => !stale && setImage(made),
      () => !stale && setFailed(true),
    );
    return () => {
      stale = true;
    };
  }, [url, attempt]);

  return (
    <>
      <div className="flex items-start justify-between gap-cp-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-cp-dialog-title font-bold">
            Your QR code
          </h2>
          <p className="mt-cp-1 text-cp-body text-ink-soft">
            Add it to an invitation or print it for the table. Guests scan it to send you a recipe.
          </p>
        </div>
        <button type="button" className="icon-close-btn shrink-0" onClick={onClose} aria-label="Close">
          <XIcon size={ICON_SIZE.md} />
        </button>
      </div>
      <div className="flex flex-col items-center gap-cp-3 rounded bg-[var(--cp-surface-muted)] p-cp-5">
        <div className="grid h-[220px] w-[220px] place-items-center rounded bg-white">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt={`QR code for ${collection.title}`} width={220} height={220} />
          ) : failed ? null : (
            <SpinnerIcon size={ICON_SIZE.lg} />
          )}
        </div>
        <p className="break-words text-center text-cp-body font-bold">{collection.title}</p>
      </div>
      {failed ? (
        <>
          <p role="alert" className="field-error">
            Your QR code didn&apos;t load. Try again.
          </p>
          <button type="button" className="btn btn-primary w-full" onClick={() => setAttempt((count) => count + 1)}>
            Try again
          </button>
        </>
      ) : (
        <a
          className="btn btn-primary w-full"
          {...(image ? { href: image, download: "Recipe collection QR code.png" } : { "aria-disabled": true })}
          onClick={() => image && track("collection_shared", { collectionId: collection.id, method: "qr" })}
        >
          Download image
        </a>
      )}
    </>
  );
}
