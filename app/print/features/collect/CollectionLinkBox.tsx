"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon, ICON_SIZE, LinkIcon } from "@/components/icons";
import { track } from "@/lib/analytics";
import type { RecipeCollection } from "@/lib/book/collection";
import { collectionUrl } from "@/lib/collections";
import { copyLink, opensShareSheet, shareLink } from "@/lib/shareLink";

/** One box: the link, and the button that takes it. */
export function CollectionLinkBox({
  collection,
  copyOnly = false,
}: {
  collection: RecipeCollection;
  /** Its button only copies, even on a phone: the other ways are beside it. */
  copyOnly?: boolean;
}) {
  const url = collectionUrl(collection.token);
  const [copied, setCopied] = useState(false);
  const sheet = !copyOnly && opensShareSheet();

  async function share() {
    const method = sheet
      ? await shareLink(url, `Add a recipe to ${collection.title}`)
      : (await copyLink(url))
        ? "copy"
        : null;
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
