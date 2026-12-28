"use client";

import { useState, type ComponentType } from "react";
import { CheckIcon, CopyIcon, ExternalIcon, ICON_SIZE, LinkIcon } from "@/components/icons";
import { track } from "@/lib/analytics";
import type { RecipeCollection } from "@/lib/book/collection";
import { collectionUrl } from "@/lib/collections";
import { copyLink, opensShareSheet, shareLink } from "@/lib/shareLink";

/** One box: the link, and the button that takes it. */
export function CollectionLinkBox({ collection }: { collection: RecipeCollection }) {
  const url = collectionUrl(collection.token);
  const [copied, setCopied] = useState(false);
  const sheet = opensShareSheet();

  async function share() {
    const method = await shareLink(url, `Add a recipe to ${collection.title}`);
    if (!method) return;
    track("collection_shared", { collectionId: collection.id, method });
    if (method === "copy") {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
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
        {copied ? "Copied" : sheet ? "Share" : "Copy"}
      </button>
    </div>
  );
}

/** The link as the page editor's title: copy it, or open the page it leads to. */
export function CollectionLinkTitle({ collection }: { collection: RecipeCollection }) {
  const url = collectionUrl(collection.token);
  return (
    <div className="flex min-w-0 items-center gap-cp-2 rounded bg-page py-cp-2 pl-cp-3 pr-cp-1">
      <span className="min-w-0 truncate text-cp-body">{url.replace(/^https?:\/\//, "")}</span>
      <CopyLinkIcon collection={collection} icon={CopyIcon} />
      <a
        className="icon-close-btn -my-cp-2 -ml-cp-3 shrink-0 !text-brand"
        href={url}
        target="_blank"
        rel="noopener"
        aria-label="Open page"
        title="Open page"
      >
        <ExternalIcon size={ICON_SIZE.md} />
      </a>
    </div>
  );
}

/** The link in one press: a check says it's copied. */
export function CopyLinkIcon({
  collection,
  icon: Icon = LinkIcon,
}: {
  collection: RecipeCollection;
  icon?: ComponentType<{ size?: number }>;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!(await copyLink(collectionUrl(collection.token)))) return;
    track("collection_shared", { collectionId: collection.id, method: "copy" });
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <button
        type="button"
        className={`icon-close-btn -my-cp-2 -ml-cp-2 shrink-0 !text-brand ${copied ? "!flex !w-auto items-center gap-cp-1 px-cp-3" : ""}`}
        aria-label="Copy link"
        title="Copy link"
        onClick={() => void copy()}
      >
        {copied ? <CheckIcon size={ICON_SIZE.md} /> : <Icon size={ICON_SIZE.md} />}
        {copied ? <span className="text-cp-caption font-bold">Copied</span> : null}
      </button>
      <span className="sr-only" role="status">
        {copied ? "Link copied" : ""}
      </span>
    </>
  );
}
