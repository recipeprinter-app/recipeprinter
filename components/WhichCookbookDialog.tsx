"use client";

import type { ReactNode } from "react";
import { Dialog } from "@/components/Dialog";
import { BookIcon, ChevronRightIcon, ICON_SIZE, PlusIcon, XIcon } from "@/components/icons";
import { projectListTitle } from "@/lib/projectLibrary";
import type { PrintProjectSummary } from "@/types/recipe";

/** Which book to open: a new one, or one they have. */
export type CookbookChoice = { to: "new" } | { to: "book"; projectId: string };

/**
 * Start a cookbook, on the homepage's Cookbook tab, pressed by someone who
 * already has cookbooks: they often came back to work on one of them.
 *
 * Only there. It used to come up on the Print recipes tab, in the way of
 * people who just wanted to print (Amelia, 2026-12-30).
 * components/PrinterWorkspace decides. Each row goes straight to the book,
 * with no second button to press.
 */
export function WhichCookbookDialog({
  cookbooks,
  onChoose,
  onClose,
}: {
  /** Newest first, never empty. */
  cookbooks: PrintProjectSummary[];
  onChoose: (choice: CookbookChoice) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      onClose={onClose}
      labelledBy="which-cookbook-title"
      className="sheet-scrim"
      panelClassName="sheet sheet--sm"
      portal
    >
      <button
        type="button"
        className="icon-close-btn absolute right-3 top-3 z-10"
        aria-label="Close"
        onClick={onClose}
      >
        <XIcon size={ICON_SIZE.md} />
      </button>
      <h2 id="which-cookbook-title" className="pr-10 text-cp-dialog-title font-extrabold tracking-tight">
        Which cookbook?
      </h2>
      <ul className="flex flex-col gap-cp-2">
        <Row
          cover={<PlusIcon size={ICON_SIZE.lg} />}
          title="Create a new cookbook"
          onClick={() => onChoose({ to: "new" })}
        />
        {cookbooks.map((book) => (
          <Row
            key={book.id}
            cover={
              book.coverThumbs[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img referrerPolicy="no-referrer" src={book.coverThumbs[0]} alt="" className="h-full w-full object-cover" />
              ) : (
                <BookIcon size={ICON_SIZE.lg} />
              )
            }
            title={projectListTitle(book)}
            detail={`${book.recipeCount} recipe${book.recipeCount === 1 ? "" : "s"} · Updated ${updated(book)}`}
            onClick={() => onChoose({ to: "book", projectId: book.id })}
          />
        ))}
      </ul>
    </Dialog>
  );
}

/** "Dec 28", with the year only when it isn't this one, so it fits a phone. */
function updated(book: PrintProjectSummary): string {
  const date = new Date(Number(book.updatedAt || book.createdAt) || Date.now());
  const thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(thisYear ? {} : { year: "numeric" }) });
}

function Row({ cover, title, detail, onClick }: { cover: ReactNode; title: string; detail?: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-cp-3 rounded-md border border-line bg-card p-cp-2 pr-cp-3 text-left transition-colors hover:border-line-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cp-accent)]"
        onClick={onClick}
      >
        <span
          className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-sm bg-[var(--cp-surface-muted)] text-ink-soft"
          aria-hidden
        >
          {cover}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-cp-body font-bold leading-snug">{title}</span>
          {detail && <span className="mt-[2px] block text-cp-caption text-ink-soft">{detail}</span>}
        </span>
        <ChevronRightIcon size={ICON_SIZE.md} className="shrink-0 text-ink-soft" />
      </button>
    </li>
  );
}
