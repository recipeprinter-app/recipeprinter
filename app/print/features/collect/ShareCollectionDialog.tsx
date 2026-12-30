"use client";

import { useId, type ReactNode } from "react";
import { CollectionLinkBox } from "@/app/print/features/collect/CollectionLinkBox";
import { Dialog } from "@/components/Dialog";
import {
  ExternalIcon,
  FacebookIcon,
  ICON_SIZE,
  MailIcon,
  MessageIcon,
  MoreHorizontalIcon,
  WhatsAppIcon,
  XIcon,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import type { RecipeCollection } from "@/lib/book/collection";
import { collectionUrl } from "@/lib/collections";
import { opensShareSheet, shareLink } from "@/lib/shareLink";

/**
 * Sending a collection's page to people: copy the link, open the page, or start
 * a message with the link already in it. Opens by itself once, when the page is
 * first published, and from Share beside Save after that (Amelia, 2026-12-29).
 */
export function ShareCollectionDialog({
  collection,
  published,
  paused,
  onClose,
}: {
  collection: RecipeCollection;
  /** It was only just made. */
  published: boolean;
  /** Its page takes nothing now, whoever it is sent to. */
  paused: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const url = collectionUrl(collection.token);
  const words = `I'm collecting recipes for ${collection.title}. Add yours here:`;
  const message = encodeURIComponent(`${words} ${url}`);
  const sent = (method: "text" | "email" | "facebook" | "whatsapp") => () =>
    track("collection_shared", { collectionId: collection.id, method });

  return (
    <Dialog onClose={onClose} labelledBy={titleId} className="sheet-scrim" panelClassName="sheet sheet--sm" portal>
      <div className="flex items-start justify-between gap-cp-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-cp-dialog-title font-bold">
            {published ? "Your page is ready to share" : "Share your page"}
          </h2>
          <p className="mt-cp-1 text-cp-body text-ink-soft">
            {paused
              ? "Your page isn't accepting recipes right now."
              : "Anyone with the link can send you a recipe."}
          </p>
        </div>
        <button type="button" className="icon-close-btn shrink-0" onClick={onClose} aria-label="Close">
          <XIcon size={ICON_SIZE.md} />
        </button>
      </div>
      <CollectionLinkBox collection={collection} copyOnly />
      <div className="grid grid-cols-2 gap-cp-2 touch:gap-cp-3">
        <Way href={`sms:?&body=${message}`} icon={<MessageIcon size={ICON_SIZE.md} />} onClick={sent("text")}>
          Text
        </Way>
        <Way
          href={`mailto:?subject=${encodeURIComponent(`Add a recipe to ${collection.title}`)}&body=${message}`}
          icon={<MailIcon size={ICON_SIZE.md} />}
          onClick={sent("email")}
        >
          Email
        </Way>
        <Way
          newTab
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
          icon={<FacebookIcon size={ICON_SIZE.md} />}
          onClick={sent("facebook")}
        >
          Facebook
        </Way>
        <Way newTab href={`https://wa.me/?text=${message}`} icon={<WhatsAppIcon size={ICON_SIZE.md} />} onClick={sent("whatsapp")}>
          WhatsApp
        </Way>
        {/* The phone's own list: Messenger, Instagram and whatever else is on it. */}
        {opensShareSheet() ? (
          <button
            type="button"
            className="btn btn-secondary col-span-2"
            onClick={async () => {
              const method = await shareLink(url, words);
              if (method) track("collection_shared", { collectionId: collection.id, method });
            }}
          >
            <MoreHorizontalIcon size={ICON_SIZE.md} />
            More ways to share
          </button>
        ) : null}
      </div>
      <a className="btn btn-ghost w-full" href={url} target="_blank" rel="noopener">
        <ExternalIcon size={ICON_SIZE.md} />
        Open page
      </a>
    </Dialog>
  );
}

function Way({
  href,
  icon,
  newTab = false,
  onClick,
  children,
}: {
  href: string;
  icon: ReactNode;
  newTab?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <a className="btn btn-secondary" href={href} onClick={onClick} {...(newTab ? { target: "_blank", rel: "noopener" } : {})}>
      {icon}
      {children}
    </a>
  );
}
