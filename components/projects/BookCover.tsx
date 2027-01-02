"use client";

import "@/app/print/print.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScaledPage } from "@/components/print/ScaledPage";
import { accentRootProps } from "@/lib/themeAccent";
import { QuietThemeProvider } from "@/lib/bookTheme";
import { fontRootProps } from "@/lib/themeFonts";
import { artScaleVars } from "@/lib/artScale";
import { PhotoPreviewContext } from "@/lib/photoPreview";
import { presetCardDims, getCookbookPreset } from "@/lib/cookbookPresets";
import { renderContext, renderSettingsFromSaved } from "@/lib/render/context";
import type { CoverConfig, PrintProjectSettings } from "@/types/recipe";

/**
 * A cookbook's own front cover, small: the page the book itself draws
 * (`ScaledPage`), not a drawing of one, so it can't differ from the book.
 * Loaded only where there is a cookbook to show (ProjectTile), because it
 * brings the print page's styles with it.
 */
export function BookCover({ cover, settings }: { cover: CoverConfig; settings: PrintProjectSettings }) {
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const preset = settings.bookPreset;
  const dims = presetCardDims(getCookbookPreset(preset));
  const render = useMemo(() => renderContext({ ...renderSettingsFromSaved(settings), cookbookMode: true }, []), [settings]);
  const { template, look } = render;
  const accentRoot = accentRootProps(look.accent, template);
  const fontRoot = fontRootProps(look.titleFont, look.textFont, template);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setHeight(element.clientHeight);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  return (
    <div
      ref={box}
      className={`project-tile__cover ${accentRoot.className} ${fontRoot.className}${render.background ? "" : " recipe-background-off"}`}
      style={{ ...accentRoot.style, ...fontRoot.style, ...artScaleVars(look.artScale) }}
    >
      {height > 0 && (
        <PhotoPreviewContext.Provider value="preview">
          <QuietThemeProvider quiet={render.quiet}>
            <ScaledPage
              sheet={{ id: "cover-front", slots: [{ kind: "cover", id: "cover-front", cover, side: "front" }], backGroupNeeded: false }}
              isLastSheet
              activeSlotIndex={-1}
              activeSide="front"
              scale={height / dims.h}
              size={render.cardSize}
              template={template}
              doubleSided={false}
              showDescription={false}
              showCutLines={false}
              cookbookMode
              preset={preset}
              fontScale={look.fontScale}
              pageLooks={render.pageLooks}
              sampleLines={Boolean(settings.sampleLines)}
            />
          </QuietThemeProvider>
        </PhotoPreviewContext.Provider>
      )}
    </div>
  );
}
