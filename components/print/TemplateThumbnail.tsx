"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  RecipeCardFace,
  type PrintCardSize,
  type RecipePrintTemplate,
} from "@/components/RecipeCardPrint";
import { PAGE_DIMS } from "@/lib/printGeometry";
import { useNearViewport } from "@/lib/useNearViewport";
import type { Recipe } from "@/types/recipe";

// Short on purpose: the thumbnail draws this at about one and a half times the card's own
// type size (see `.recipe-template-option__scaler` in print.css), so it has to
// fit a 6x4 card at that size with room left for a theme's art.
const THUMB_RECIPE: Recipe = {
  title: "Lemon Pasta",
  servings: 4,
  totalTime: "25 min",
  ingredients: [
    { name: "12 oz spaghetti" },
    { name: "2 lemons" },
    { name: "1 cup parmesan" },
  ],
  instructions: [
    { step: 1, text: "Boil the spaghetti." },
    { step: 2, text: "Toss with lemon and parmesan." },
  ],
};

// The theme picker thumbnails render the *real* card (the same RecipeCardFace
// the print output uses) shrunk to fit, rather than a hand-built HTML mockup
// styled to approximate it. The mockups drifted from the real templates —
// different spacing, stray image placeholders, a BBQ preview that didn't look
// like the BBQ card — because nothing kept them in sync. A scaled real card
// can't drift: it *is* the template.
const TEMPLATE_THUMB_SIZE: PrintCardSize = "card-6x4";
// The WHOLE card, fit to the cell's width. It used to zoom to 1.95x and crop
// to the card's top half so the sample recipe's type was legible, which cut
// off every theme whose art sits at the foot of the card (Garden's tomatoes,
// the cutlery, the groceries, Heirloom): nothing in the picker said they had
// any. Every theme now shows top and bottom alike, and the sample recipe is
// kept legible by enlarging its type inside the card (print.css) rather than
// by zooming the card itself.

/**
 * True once the page has loaded and the cook's own cards are on screen, so what
 * downloads next competes with nothing, and true from then on. The load event
 * alone isn't enough: a project of 40 recipes is still being laid out when it
 * fires. Each caller waits for its own idle moment, so eighteen cards don't
 * draw in one go.
 */
function useAfterFirstCards(cardsDrawn: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!cardsDrawn || ready) return;
    let cancel = () => {};
    const whenIdle = () => {
      if (typeof window.requestIdleCallback === "function") {
        const id = window.requestIdleCallback(() => setReady(true), { timeout: 2000 });
        cancel = () => window.cancelIdleCallback(id);
      } else {
        const id = window.setTimeout(() => setReady(true), 300);
        cancel = () => window.clearTimeout(id);
      }
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });
    return () => {
      window.removeEventListener("load", whenIdle);
      cancel();
    };
  }, [cardsDrawn, ready]);
  return ready;
}

export function TemplateThumbnail({
  template,
  cardsDrawn,
}: {
  template: RecipePrintTemplate;
  /** The cook's own pages are on screen (`ThemePicker.cardsDrawn`). */
  cardsDrawn: boolean;
}) {
  const recipe = THUMB_RECIPE;
  const dims = PAGE_DIMS[TEMPLATE_THUMB_SIZE];
  const ref = useRef<HTMLDivElement | null>(null);
  // Each sample card is set in its theme's own fonts. On a phone the picker is
  // below the recipe, and drawing it at once put eleven other themes' fonts
  // (360 kB) in front of the page's own scripts: two seconds on a slow
  // connection (measured 2026-12-30). So a tile draws when it's near view, or
  // once the cook's own cards are up, whichever is first, and then stays.
  const near = useNearViewport(ref, null, { showMargin: "200px 0px", hideMargin: "100000px" });
  const settled = useAfterFirstCards(cardsDrawn);
  const drawn = near || settled;
  // Fit the fixed-size real card to whatever width the picker cell happens to
  // be (it varies with panel/drawer width), the same transform-scale trick
  // ScaledPage uses. Starts at a sensible guess so
  // first paint is close; the observer sets the exact scale from the measured
  // cell width.
  const [scale, setScale] = useState(0.22);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / dims.w);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [dims.w]);

  return (
    <div ref={ref} className="recipe-template-option__thumb" aria-hidden>
      <div
        className="recipe-page-scaler recipe-template-option__scaler"
        style={
          {
            "--page-scale": scale,
            "--page-w": `${dims.w}px`,
            "--page-h": `${dims.h}px`,
          } as CSSProperties
        }
      >
        <div className="recipe-page-scaler__inner">
          <div className={`recipe-print-preview recipe-print-preview--${TEMPLATE_THUMB_SIZE}`}>
            <div
              className={`recipe-card-set recipe-card-set--${TEMPLATE_THUMB_SIZE} recipe-template--${template}`}
            >
              <div className="recipe-card-page recipe-card-page--front">
                {drawn ? (
                  <RecipeCardFace
                    recipe={recipe}
                    ingredients={recipe.ingredients}
                    instructions={recipe.instructions}
                    side="front"
                    showHeader
                    layout="standard"
                    hasBackFace={false}
                    showImage={Boolean(recipe.image)}
                    template={template}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
