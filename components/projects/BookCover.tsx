"use client";

import "@/app/print/print.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScaledPage } from "@/components/print/ScaledPage";
import { accentRootProps } from "@/lib/themeAccent";
import { QuietThemeProvider } from "@/lib/bookTheme";
import { fontRootProps } from "@/lib/themeFonts";
import { artScaleVars } from "@/lib/artScale";
import { PhotoPreviewContext } from "@/lib/photoPreview";
import { bookRecipeImage } from "@/lib/bookPhotos";
import { presetCardDims, getCookbookPreset } from "@/lib/cookbookPresets";
import { PAGE_DIMS } from "@/lib/printGeometry";
import { getRecipeFaces } from "@/lib/recipeCardLayout";
import { RecipeFieldsProvider } from "@/lib/recipeFieldsContext";
import { renderContext, renderSettingsFromSaved } from "@/lib/render/context";
import { ThemeArtProvider } from "@/lib/themeArt";
import type { SheetSlot } from "@/lib/usePrintSheets";
import type { CoverConfig, PrintProjectSettings, QueueItem } from "@/types/recipe";

const NO_ITEMS: QueueItem[] = [];

/** A cookbook's own front cover, small. */
export function BookCover({ cover, settings }: { cover: CoverConfig; settings: PrintProjectSettings }) {
  return <SmallPage settings={settings} cookbook slotFor={() => ({ kind: "cover", id: "cover-front", cover, side: "front" })} />;
}

/** A project's first recipe as it prints, for one with no photo or cover to
    show. Without the photo on a card: it is drawn because that couldn't be had. */
export function RecipePage({ item, settings, cookbook }: { item: QueueItem; settings: PrintProjectSettings; cookbook: boolean }) {
  const items = useMemo(() => [item], [item]);
  return (
    <SmallPage
      settings={settings}
      cookbook={cookbook}
      items={items}
      slotFor={(render) => {
        const image = cookbook ? bookRecipeImage(item, undefined, render.ownPhotosOnly, render.websitePhotos) : undefined;
        const recipe = { ...item.recipe!, image };
        const showPhoto = render.photosOn && Boolean(image);
        const showSourceUrl = render.sourceUrlOn;
        const { front } = getRecipeFaces(recipe, render.cardSize, {
          hasPhoto: showPhoto,
          showSourceUrl,
          template: render.template,
          fontScale: render.look.fontScale,
        });
        return {
          kind: "recipe", recipeId: item.id, recipe, label: recipe.title, front, back: null, hasBack: false,
          isContinuation: false, queueIndex: 0, showPhoto, showSourceUrl,
        };
      }}
    />
  );
}

/**
 * One page of a saved project, small: the page the project itself draws
 * (`ScaledPage`), not a drawing of one, so it can't differ from it.
 * Loaded only where there is one to show (ProjectTile), because it brings the
 * print page's styles with it.
 */
function SmallPage({
  settings,
  cookbook,
  items = NO_ITEMS,
  slotFor,
}: {
  settings: PrintProjectSettings;
  cookbook: boolean;
  items?: readonly QueueItem[];
  slotFor: (render: ReturnType<typeof renderContext>) => SheetSlot;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const preset = settings.bookPreset;
  const render = useMemo(
    () => renderContext({ ...renderSettingsFromSaved(settings), cookbookMode: cookbook }, items),
    [settings, cookbook, items],
  );
  const dims = cookbook ? presetCardDims(getCookbookPreset(preset)) : PAGE_DIMS[render.cardSize];
  const { template, look } = render;
  const accentRoot = accentRootProps(look.accent, template);
  const fontRoot = fontRootProps(look.titleFont, look.textFont, template);
  const themeArt = useMemo(() => ({ posterColor: look.posterColor, utensil: look.utensil }), [look.posterColor, look.utensil]);
  const wide = dims.w > dims.h;

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  return (
    <div
      ref={box}
      className={`project-tile__cover${wide ? " project-tile__cover--wide" : ""} ${accentRoot.className} ${fontRoot.className}${render.background ? "" : " recipe-background-off"}`}
      style={{ ...accentRoot.style, ...fontRoot.style, ...artScaleVars(look.artScale) }}
    >
      {width > 0 && (
        <PhotoPreviewContext.Provider value="preview">
          <ThemeArtProvider value={themeArt}>
          <RecipeFieldsProvider value={render.fieldSwitches} headings={render.recipeHeadings} words={render.printedWords}>
          <QuietThemeProvider quiet={render.quiet}>
            <ScaledPage
              sheet={{ id: "small-page", slots: [slotFor(render)], backGroupNeeded: false }}
              isLastSheet
              activeSlotIndex={-1}
              activeSide="front"
              scale={width / dims.w}
              size={render.cardSize}
              template={template}
              doubleSided={false}
              showDescription={render.descriptionOn}
              showCutLines={false}
              cookbookMode={cookbook}
              preset={preset}
              fontScale={look.fontScale}
              photoScale={look.photoScale}
              pageLooks={render.pageLooks}
              sampleLines={Boolean(settings.sampleLines)}
            />
          </QuietThemeProvider>
          </RecipeFieldsProvider>
          </ThemeArtProvider>
        </PhotoPreviewContext.Provider>
      )}
    </div>
  );
}
