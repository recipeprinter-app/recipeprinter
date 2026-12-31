"use client";

import { Dialog } from "@/components/Dialog";
import { PartnerCookbookPrice } from "@/components/PartnerCookbookPrice";
import { ProDialogArt } from "@/components/ProDialogArt";
import { ICON_SIZE, XIcon } from "@/components/icons";
import { useBookKindWords } from "@/lib/bookKind";
import type { ProDialogImage } from "@/lib/proUpgradeCopy";
import { whenCollecting } from "@/lib/collectRecipesLive";
import { useVisitorPrices } from "@/lib/visitorCurrency";
import { STUDIO_PRICE_FALLBACKS } from "@/lib/studioProduct";

/** Which Studio line a book gets: its price, or that this book already has it. */
export type StudioWelcomeMode = "pitch" | "included";
export interface StudioWelcome {
  mode: StudioWelcomeMode;
  /** Opens the Studio upgrade dialog. */
  getStudio: () => void;
}

/** A finished, printed cookbook: its cover in the computer's tall panel, and
    a book lying open in the phone's wide band, where the cover would lose its
    title to the crop. */
const ART: ProDialogImage[] = [
  {
    src: "/images/cookbook.jpeg",
    phoneSrc: "/images/cookbook-onboarding-hero.jpg",
    alt: "A finished, printed cookbook",
    width: 1600,
    height: 2400,
  },
];

/** The same two pictures for a binder: one finished, and one lying open. */
const BINDER_ART: ProDialogImage[] = [
  {
    src: "/images/binder/binder-welcome.jpg",
    phoneSrc: "/images/binder/binder-welcome-phone.jpg",
    alt: "A finished recipe binder with its printed cover",
    width: 1220,
    height: 1500,
  },
];

/**
 * A new cookbook's welcome, on one screen (Amelia, 2026-12-27): a finished
 * book, that previewing one is free, and what Studio adds. It was a
 * three-step tour that showed the price and never said the preview was free;
 * most people who opened an empty cookbook left without adding a recipe.
 *
 * A binder gets this same screen, layout and price in its own words and
 * pictures (Amelia, 2026-12-30).
 *
 * "Start adding recipes" opens the Add dialog. "Look around first", the X and
 * Escape leave the cook in the book with nothing else opened.
 */
export function CookbookWelcomeDialog({
  open,
  partner = false,
  studio,
  onAddRecipes,
  onLookAround,
  onClose,
}: {
  open: boolean;
  /** A partner's books are free: no price. */
  partner?: boolean;
  studio?: StudioWelcome;
  onAddRecipes: () => void;
  onLookAround: () => void;
  /** The X and Escape. */
  onClose: () => void;
}) {
  const { label: local } = useVisitorPrices();
  const { kind, say } = useBookKindWords();
  if (!open) return null;
  const included = studio?.mode === "included";

  return (
    <Dialog
      onClose={onClose}
      labelledBy="cookbook-welcome-title"
      className="sheet-scrim no-print"
      // Taller than its words on a computer, so the photo has room; the buttons
      // keep to the bottom and the gap falls above them (Amelia, 2026-12-28).
      panelClassName="sheet sheet--split sheet--lg cookbook-welcome sm:min-h-[356px]"
      portal
    >
      <button
        type="button"
        className="icon-close-btn cookbook-welcome__close absolute right-3 top-3 z-10"
        aria-label="Close"
        onClick={onClose}
      >
        <XIcon size={ICON_SIZE.md} />
      </button>
      <ProDialogArt images={kind === "binder" ? BINDER_ART : ART} className="cookbook-welcome__art shrink-0 sm:w-[42%]" />
      <div className="flex min-w-0 flex-1 flex-col gap-cp-5 p-cp-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:overflow-y-auto sm:p-cp-6">
        <div>
          <h2 id="cookbook-welcome-title" className="text-cp-dialog-title font-extrabold tracking-tight sm:pr-8">
            {kind === "binder" ? "Create your own recipe binder" : "Create your own cookbook"}
          </h2>
          <p className="mt-cp-2 text-cp-body leading-normal text-ink-soft">
            {/* A book already theirs to design and download has no preview. */}
            {say(
              partner || included
                ? "Bring your favorite recipes together in a personalized cookbook."
                : "Bring your favorite recipes together in a personalized cookbook that you can preview for free.",
            )}
          </p>
        </div>
        {partner ? (
          <PartnerCookbookPrice className="cookbook-tour__price !mt-0" />
        ) : (
          <div className="cookbook-welcome__studio rounded-xl p-cp-4 text-cp-body">
            <p className="flex flex-wrap items-baseline justify-between gap-x-cp-1 text-cp-body-lg font-semibold leading-normal text-ink">
              <span className="whitespace-nowrap">Studio</span>
              <span data-studio-price className="whitespace-nowrap">
                {included ? "Included" : `${local(STUDIO_PRICE_FALLBACKS.monthly)}/month`}
              </span>
            </p>
            <p className="mt-cp-1 leading-normal text-ink-soft">
              {say(whenCollecting(
                "Collect recipes from everyone with one link, customize covers, chapters and page layouts, and download",
                "Customize covers, chapters and page layouts and download",
              ))}{" "}
              <span className="whitespace-nowrap">print-ready</span> {say("cookbook PDFs.")}
            </p>
          </div>
        )}
        <div className="cookbook-welcome__actions flex flex-col gap-cp-2 sm:mt-auto sm:flex-row-reverse">
          <button type="button" className="btn btn-primary" onClick={onAddRecipes}>
            Start adding recipes
          </button>
          <button type="button" className="btn btn-ghost" onClick={onLookAround}>
            Look around first
          </button>
        </div>
      </div>
    </Dialog>
  );
}
