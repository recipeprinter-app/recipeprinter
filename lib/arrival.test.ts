// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { arrivalProps, arrivedForPdf, arriveAs, heldCardSize, releaseArrival } from "@/lib/arrival";
import { usePrintPrimary } from "@/app/print/features/print-button/usePrintPrimary";
import { readPrintPrimaryAction, rememberPrintPrimaryAction } from "@/lib/printPrimaryAction";
import { readPrintSettings, usePrintSettingsPersistence, writePrintSettings } from "@/lib/printSettings";
import type { PrintCardSize } from "@/types/recipe";
import { SEO_LANDING_PAGES, opensOn, seoCaptureProps, startsCookbook } from "@/lib/seoLandingPages";

afterEach(cleanup);
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  arriveAs(null, "job");
});

describe("what a landing page's visitor arrives to", () => {
  it("holds the page's card size or PDF button for that job only, until the cook chooses", () => {
    arriveAs("card", "job");
    expect(heldCardSize("job")).toBe("card-6x4");
    // Another project in the same tab opens at the browser's own size.
    expect(heldCardSize("another-job")).toBeNull();
    expect(arrivedForPdf("job")).toBe(false);
    releaseArrival();
    expect(heldCardSize("job")).toBeNull();
    // Still where they came from, for analytics.
    expect(arrivalProps()).toEqual({ opensAs: "card" });

    arriveAs("pdf", "job");
    expect(arrivedForPdf("job")).toBe(true);
    expect(heldCardSize("job")).toBeNull();

    arriveAs(null, "job");
    expect(arrivedForPdf("job")).toBe(false);
    expect(arrivalProps()).toEqual({});
  });
});

describe("what a landing page set is never this browser's own setting", () => {
  const settings = {
    template: "document" as const, doubleSided: true, showCutLines: false, twoPerSheet: false,
    showPhoto: true, showSourceUrl: true, themeLooks: {},
  };
  const nothing = () => {};
  const persist = (first: { cardSize: PrintCardSize; showPhoto?: boolean }) => {
    const sizes: PrintCardSize[] = [];
    const hook = renderHook(
      (now: { cardSize: PrintCardSize; showPhoto?: boolean }) =>
        usePrintSettingsPersistence(new URLSearchParams() as never, {
          ...settings, ...now, cookbookMode: false,
          setCardSize: (size: PrintCardSize) => sizes.push(size), setTemplate: nothing, setDoubleSided: nothing,
          setShowCutLines: nothing, setTwoPerSheet: nothing, setShowPhoto: nothing, setShowSourceUrl: nothing, setThemeLooks: nothing,
        }),
      { initialProps: first },
    );
    return { ...hook, sizes };
  };

  it("keeps the stored card size through other changes, until they pick a size", () => {
    writePrintSettings({ ...settings, cardSize: "letter" });
    window.sessionStorage.setItem("recipeprinter:project-meta:v1", JSON.stringify({ sections: [], projectId: "job" }));
    arriveAs("card", "job");
    const { rerender, sizes } = persist({ cardSize: "letter" });
    // A reload of the same job opens at the size it arrived at.
    expect(sizes).toEqual(["card-6x4"]);
    rerender({ cardSize: "card-6x4" });
    rerender({ cardSize: "card-6x4", showPhoto: false });
    expect(readPrintSettings()).toMatchObject({ cardSize: "letter", showPhoto: false });
    rerender({ cardSize: "letter", showPhoto: false });
    rerender({ cardSize: "card-6x4", showPhoto: false });
    expect(readPrintSettings()?.cardSize).toBe("card-6x4");
  });

  it("puts PDF on the button without remembering it, until they pick another", () => {
    rememberPrintPrimaryAction("png");
    arriveAs("pdf", "job");
    const { result } = renderHook(() => usePrintPrimary("job"));
    expect(result.current.storedPrintPrimary).toBe("pdf");
    act(() => result.current.choosePrintPrimary("pdf"));
    expect(result.current.storedPrintPrimary).toBe("pdf");
    expect(readPrintPrimaryAction()).toBe("png");
    act(() => result.current.choosePrintPrimary("print"));
    expect(result.current.storedPrintPrimary).toBe("print");
    expect(readPrintPrimaryAction()).toBe("print");
  });
});

/**
 * What a landing page promises is what opens (docs/product-principles.md, 3).
 * The recipe card page used to open a full page, and the bridal shower page
 * offered to scan one photo while its settings said "Start a cookbook".
 */
describe("every landing page opens what it promises", () => {
  const bySlug = (slug: string) => SEO_LANDING_PAGES.find((page) => page.slug === slug)!;

  it("says so for every button the page has, the main one first", () => {
    for (const page of SEO_LANDING_PAGES) {
      const main = opensOn(page);
      const buttons = new Set([
        main,
        ...(page.giveWays ? ["cookbook", "gift"] : []),
        ...(page.ledeCookbookLink ? ["cookbook"] : []),
      ]);
      expect(new Set(page.opensAs), page.slug).toEqual(buttons);
      expect(page.opensAs.length, `${page.slug}: said twice`).toBe(buttons.size);
      expect(main === "gift", page.slug).toBe(Boolean(page.cta));
    }
  });

  it("names a card, PDF, binder or cookbook in its address only when it opens one", () => {
    expect(opensOn(bySlug("recipe-card-printer"))).toBe("card");
    expect(opensOn(bySlug("canva-recipe-card-alternative"))).toBe("card");
    expect(opensOn(bySlug("convert-recipe-to-pdf"))).toBe("pdf");
    expect(opensOn(bySlug("recipe-binder"))).toBe("binder");
    for (const page of SEO_LANDING_PAGES) {
      if (/cookbook|recipe-book/.test(page.slug)) expect(startsCookbook(page), page.slug).toBe(true);
    }
  });

  it("has no button words or import settings that never show", () => {
    for (const page of SEO_LANDING_PAGES) {
      if (startsCookbook(page) || page.cta) {
        expect(page.initialImportMode, page.slug).toBeUndefined();
      } else if (page.importSubmitLabel) {
        expect(seoCaptureProps(page).submitLabel, page.slug).toBe(page.importSubmitLabel);
      }
    }
  });
});
