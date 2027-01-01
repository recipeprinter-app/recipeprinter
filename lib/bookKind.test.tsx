// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CookbookReadyDialog } from "@/components/CookbookReadyDialog";
import { CookbookWelcomeDialog } from "@/components/CookbookWelcomeDialog";
import { arriveAs, releaseArrival } from "@/lib/arrival";
import { BookWordsProvider, bookKindOf, wordsFor, type BookKind } from "@/lib/bookKind";
import { STUDIO_BOOKS_BENEFIT } from "@/lib/planBenefits";
import { STUDIO_TRIGGERS, studioAddonTitle, studioUpgradeCopy, COLLECT_BOOKS_BENEFIT } from "@/lib/studioUpgradeCopy";

afterEach(cleanup);
beforeEach(() => {
  window.sessionStorage.clear();
  arriveAs(null, "book");
});

describe("which book is a binder", () => {
  it("the one begun from the binder page, in this tab, whatever the cook chooses after", () => {
    arriveAs("binder", "book");
    releaseArrival();
    expect(bookKindOf({ projectId: "book" })).toBe("binder");
    expect(bookKindOf({ projectId: "another-book" })).toBe("cookbook");
    expect(bookKindOf({})).toBe("cookbook");
    arriveAs("cookbook", "book");
    expect(bookKindOf({ projectId: "book" })).toBe("cookbook");
  });

  it("one saved as a binder, in any tab", () => {
    expect(bookKindOf({ projectId: "saved", bookKind: "binder" })).toBe("binder");
  });
});

describe("a binder's words", () => {
  const binder = wordsFor("binder");

  it("every Studio dialog says binder and sections, and the plan still includes unlimited cookbooks", () => {
    for (const trigger of Object.values(STUDIO_TRIGGERS)) {
      const copy = studioUpgradeCopy(trigger, binder);
      const unlimited = trigger === STUDIO_TRIGGERS.collect ? COLLECT_BOOKS_BENEFIT : STUDIO_BOOKS_BENEFIT;
      const said = [copy.title, copy.ctaLabel, ...copy.studioLed!.filter((line) => line !== unlimited)].join(" ");
      expect(said, trigger).not.toMatch(/cookbook|chapter|your book\b/i);
      expect(copy.studioLed, trigger).toContain(unlimited);
      expect(copy.studioLed).toHaveLength(studioUpgradeCopy(trigger).studioLed!.length);
    }
    expect(studioUpgradeCopy(STUDIO_TRIGGERS.chapters, binder).title).toBe("Organize your binder into sections with Studio");
  });

  it("a Pro Annual member's add-on dialog keeps the binder's title", () => {
    const { title } = studioUpgradeCopy(STUDIO_TRIGGERS.download, binder);
    expect(studioAddonTitle(title)).toBe("Download your binder with Studio");
  });
});

const inBook = (kind: BookKind, dialog: React.ReactNode) => render(<BookWordsProvider kind={kind}>{dialog}</BookWordsProvider>);

describe("a binder's welcome", () => {
  const welcome = (kind: BookKind) => {
    const { unmount } = inBook(kind, <CookbookWelcomeDialog open onAddRecipes={vi.fn()} onLookAround={vi.fn()} onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog");
    const shown = {
      words: dialog.textContent!,
      price: dialog.querySelector("[data-studio-price]")!.textContent,
      buttons: screen.getAllByRole("button").map((button) => button.textContent),
      picture: screen.getByRole("img").getAttribute("alt"),
    };
    unmount();
    return shown;
  };

  it("is the cookbook's, with the same price and buttons, in its own words and picture", () => {
    const cookbook = welcome("cookbook");
    const binder = welcome("binder");
    expect(binder.words).toContain("Create your own recipe binder");
    expect(binder.words).toContain("Collect recipes from everyone with one link, customize covers, sections and page layouts, and download print-ready binder PDFs.");
    expect(binder.words).not.toMatch(/cookbook|chapter/i);
    expect(binder.picture).toMatch(/binder/);
    expect(binder.price).toBe(cookbook.price);
    expect(binder.buttons).toEqual(cookbook.buttons);
    expect(cookbook.words).toContain("Create your own cookbook");
  });
});

describe("a binder's download screen", () => {
  it("is ready to download as US Letter pages, and says sheet protectors, not a hole punch", () => {
    const onExport = vi.fn();
    inBook("binder", <CookbookReadyDialog open justPurchased={false} onClose={vi.fn()} onExport={onExport} onPrinterClick={vi.fn()} exportingPreset={null} exportError={null} />);
    expect(screen.getByRole("heading", { name: "Print your binder" })).toBeTruthy();
    expect((screen.getByRole("radio", { name: "3-ring binder" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/sheet protectors/)).toBeTruthy();
    expect(screen.getByRole("dialog").textContent).not.toMatch(/punch/i);
    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(onExport).toHaveBeenCalledWith("us-letter", "standard", true);
    // Still a book they can have bound.
    fireEvent.click(screen.getByRole("radio", { name: "Hardcover" }));
    expect(screen.queryByText(/sheet protectors/)).toBeNull();
  });
});

/** A screen that writes "chapter" straight into its markup stays a cookbook's
    in a binder, usually in a menu nobody opened while checking. */
it("the builder's own screens say chapter only through say()", () => {
  const files = ["components/print", "app/print"].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((name) => name.endsWith(".tsx") && !name.includes(".test.") && !name.includes("harness"))
      .map((name) => join(dir, name)),
  );
  const fixed = files.flatMap((file) =>
    readFileSync(file, "utf8")
      .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")
      .split("\n")
      .filter((line) => /^\s*[A-Z][A-Za-z ,.']*\bchapters?\b[A-Za-z ,.']*$|(label|title|note|aria-label|placeholder|tooltip)(=|: )"[^"]*\b[Cc]hapters?\b/.test(line))
      .map((line) => `${file}: ${line.trim()}`),
  );
  // The example video shows a cookbook, whatever is open.
  expect(fixed.filter((line) => !line.includes("A recipe goes in, then a cover"))).toEqual([]);
});
