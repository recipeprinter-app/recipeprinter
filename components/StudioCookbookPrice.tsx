"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { whenCollecting } from "@/lib/collectRecipesLive";
import { useVisitorPrices } from "@/lib/visitorCurrency";
import { onCookPilotSignedInChange, readCookPilotWasSignedIn } from "@/lib/cookPilotSession";
import { onRememberedStudioChange, readRememberedStudio } from "@/lib/rememberedStudio";
import { STUDIO_MONTHLY_NOTE, STUDIO_PRICE_FALLBACKS } from "@/lib/studioProduct";

/**
 * What a cookbook costs once Studio is live, where the per-book price used to
 * be (the cookbook welcome, Make a cookbook, the homepage's Cookbook tab):
 * Studio, the full cookbook designer, and its price. In the visitor's
 * currency like every other price.
 *
 * Studio leads. The homepage's line under Start a cookbook promises no
 * preview of the cook's own book: how far one goes before Studio depends on
 * the import allowance (Amelia, 2026-12-11). The box gives monthly's promise; the welcome's last step
 * (`short`) is just the price, under its own description of Studio.
 *
 * Someone who already has Studio sees what's included instead, never a price
 * or a pitch. The last answer is remembered (lib/rememberedStudio.ts) and
 * shown at once while the plan is read again. Only the first time, with
 * nothing remembered, does it wait rather than flash a price at a member, and
 * then it holds its space so nothing below it moves.
 */
export function StudioCookbookPrice({ variant = "box" }: { variant?: "box" | "short" | "line" }) {
  const owns = useOwnsStudio();
  if (owns !== null) return <PriceWords variant={variant} owns={owns} />;
  // The line sits in a paragraph, the other two in a box of their own.
  const Hold = variant === "line" ? "span" : "div";
  return (
    <Hold className="invisible" aria-hidden="true">
      <PriceWords variant={variant} owns={false} />
    </Hold>
  );
}

function PriceWords({ variant, owns }: { variant: "box" | "short" | "line"; owns: boolean }) {
  const { label: local } = useVisitorPrices();
  const monthly = local(STUDIO_PRICE_FALLBACKS.monthly);
  if (variant === "line") {
    return owns ? (
      <>
        <b className="font-semibold text-ink">Included in your Studio plan.</b>{" "}
        <span>Design it and download it whenever you&rsquo;re ready.</span>
      </>
    ) : (
      <span>
        {whenCollecting("Cookbook design, recipe collecting", "Full cookbook design")} and PDF downloads with Studio, {monthly}/month.
      </span>
    );
  }
  if (owns) {
    return (
      <>
        <p className="cookbook-tour__amount">Included in your Studio plan</p>
        {variant === "box" && (
          <p>Add as many recipes as you like, design every page, and download it whenever you&rsquo;re ready.</p>
        )}
      </>
    );
  }
  return (
    <>
      <p className="cookbook-tour__amount">
        {monthly} <span className="cookbook-tour__per">a month for Studio</span>
      </p>
      {variant === "box" && (
        <p>
          The full cookbook designer, with print-ready downloads
          {whenCollecting(" and one link to collect recipes from everyone")}. {STUDIO_MONTHLY_NOTE}
        </p>
      )}
    </>
  );
}

function subscribeOwnsStudio(listener: () => void) {
  const stops = [onCookPilotSignedInChange(listener), onRememberedStudioChange(listener)];
  return () => stops.forEach((stop) => stop());
}

/** true / false once known; null while a signed-in cook's plan is read for
    the first time in this browser. */
function useOwnsStudio(): boolean | null {
  // Null on the server and while hydrating, so the two match.
  const known = useSyncExternalStore(
    subscribeOwnsStudio,
    () => (readCookPilotWasSignedIn() ? readRememberedStudio() : false),
    () => null,
  );
  // The plan couldn't be read, or couldn't be remembered: this answer stands
  // in for a missing one, never for a remembered one.
  const [checked, setChecked] = useState<boolean | null>(null);
  useEffect(() => {
    if (!readCookPilotWasSignedIn()) return;
    let alive = true;
    import("@/lib/cookbookDiscountCheck")
      .then(({ checkOwnsStudio }) => checkOwnsStudio())
      .catch(() => false)
      .then((result) => {
        if (alive) setChecked(result);
      });
    return () => {
      alive = false;
    };
  }, []);
  return known ?? checked;
}
