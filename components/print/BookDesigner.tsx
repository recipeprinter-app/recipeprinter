"use client";

import { useBookKindWords } from "@/lib/bookKind";
import { benefitIn } from "@/lib/studioUpgradeCopy";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { IconButton } from "@/components/Controls";
import { CheckIcon, DownloadIcon, ICON_SIZE, XIcon } from "@/components/icons";
import { ProBadge } from "@/components/ProBadge";
import { useStudioAccess } from "@/components/print/StudioFieldGate";
import { COOKBOOK_DEMO } from "@/lib/cookbookDemo";
import { EXAMPLE_COOKBOOK } from "@/lib/exampleCookbook";
import { useQueueStore } from "@/app/print/state/stores";
import { isRecipeEntry } from "@/lib/bookPages";
import { whenCollecting } from "@/lib/collectRecipesLive";
import { STUDIO_BENEFITS } from "@/lib/planBenefits";

/**
 * What Studio adds to a book (Amelia, 2026-12-11): a book without Studio
 * shows every page the designer makes, cover to back cover, in its theme,
 * and this is the one place that says what designing them takes, as the
 * next step rather than a list of locked parts. It sits at the top of the
 * Cookbook settings panel on a computer and the Pages panel on a phone,
 * neither of which grows with the recipes, so a long book never pushes it
 * out of reach. Shown only to a customer without the designer.
 *
 * Until the book has a recipe it is shorter (Amelia, 2026-12-27): what Studio
 * is for, with no list of benefits.
 *
 * "See an example" plays the designer's demo (lib/cookbookDemo.ts), the
 * homepage's own video, in a small dialog: the finished book, with nothing
 * here to click that isn't real. Beside it is a whole book to keep, the PDF
 * the marketing pages show (Amelia, 2027-01-01).
 */
export function BookDesignerIntro({ className = "" }: { className?: string }) {
  const { has, getStudio } = useStudioAccess();
  return has("cover") ? null : <DesignCard className={className} getStudio={getStudio} />;
}

function DesignCard({ className, getStudio }: { className: string; getStudio: () => void }) {
  const [example, setExample] = useState(false);
  const words = useBookKindWords();
  const { say } = words;
  const hasRecipes = useQueueStore().items.some((item) => isRecipeEntry(item) && item.status === "ready");
  return (
    <section className={`book-designer ${className}`} aria-labelledby="book-designer-title">
      <h2 id="book-designer-title" className="book-designer__title">
        {say("Design your cookbook")}
      </h2>
      {hasRecipes ? (
        <>
          <p className="book-designer__lede">{say("Turn your recipe collection into a finished cookbook with Studio.")}</p>
          <ul className="book-designer__parts">
            {STUDIO_BENEFITS.map((part) => (
              <li key={part}>
                <CheckIcon size={ICON_SIZE.sm} />
                {benefitIn(words)(part)}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="book-designer__lede">
          {say(whenCollecting(
            "Unlock Studio to collect recipes from everyone, personalize your design, and download your finished cookbook.",
            "Unlock Studio to personalize your design and download your finished cookbook.",
          ))}
        </p>
      )}
      <div className="book-designer__actions">
        <button type="button" className="btn btn-primary btn-compact book-designer__unlock" onClick={getStudio}>
          Unlock designer
          <ProBadge variant="inline" plan="studio" />
        </button>
        <button type="button" className="book-designer__example" onClick={() => setExample(true)}>
          See an example
        </button>
      </div>
      {example && (
        <BookDesignerExample
          onClose={() => setExample(false)}
          onUnlock={() => {
            setExample(false);
            getStudio();
          }}
        />
      )}
    </section>
  );
}

let showExample: (() => void) | null = null;

/** Plays the example cookbook from anywhere on /print: the import limit's
    way on for a customer with no recipes to reuse (Amelia, 2026-12-11). */
export function openCookbookExample(): void {
  showExample?.();
}

/** Mounted once on /print (DeckPane), so `openCookbookExample` has a dialog
    to open whatever panel is showing. */
export function CookbookExampleHost() {
  const { getStudio } = useStudioAccess();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    showExample = show;
    return () => {
      if (showExample === show) showExample = null;
    };
  }, []);
  if (!open) return null;
  return (
    <BookDesignerExample
      onClose={() => setOpen(false)}
      onUnlock={() => {
        setOpen(false);
        getStudio();
      }}
    />
  );
}

function BookDesignerExample({ onClose, onUnlock }: { onClose: () => void; onUnlock: () => void }) {
  return (
    <Dialog
      onClose={onClose}
      labelledBy="book-designer-example-title"
      dismissOnBackdropClick
      className="fixed inset-0 z-[var(--z-dialog)] grid place-items-center dialog-scrim p-cp-4"
      panelClassName="relative w-full max-w-3xl rounded-2xl border border-line bg-card p-cp-6 shadow-cp-lg"
      portal
    >
      <IconButton className="absolute right-3 top-3" aria-label="Close" onClick={onClose}>
        <XIcon size={ICON_SIZE.md} />
      </IconButton>
      <h2 id="book-designer-example-title" className="pr-10 text-cp-dialog-title font-bold tracking-tight">
        An example cookbook
      </h2>
      <p className="mt-cp-2 text-cp-body leading-relaxed text-ink-soft">
        A recipe goes in, then a cover, chapters and a theme, and out comes a finished book.
      </p>
      <video
        className="mt-cp-4 block w-full rounded-xl border border-line"
        src={COOKBOOK_DEMO.src}
        poster={COOKBOOK_DEMO.poster}
        width={COOKBOOK_DEMO.width}
        height={COOKBOOK_DEMO.height}
        controls
        muted
        playsInline
        autoPlay
        preload="metadata"
      />
      <div className="mt-cp-5 flex flex-wrap items-center justify-between gap-cp-3">
        <a
          href={EXAMPLE_COOKBOOK.pdfHref}
          download={`${EXAMPLE_COOKBOOK.title}.pdf`}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-cp-2 text-cp-body font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink touch:min-h-11"
        >
          <DownloadIcon size={ICON_SIZE.sm} className="flex-shrink-0" />
          Download our example apartment cookbook (PDF)
        </a>
        <button type="button" className="btn btn-primary book-designer__unlock ml-auto" onClick={onUnlock}>
          Unlock designer
          <ProBadge variant="inline" plan="studio" />
        </button>
      </div>
    </Dialog>
  );
}
