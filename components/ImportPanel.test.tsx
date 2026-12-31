// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImportPanel, type ImportCommitRef } from "@/components/ImportPanel";
import { markImportsUnlimited, resetImportUsageForTest } from "@/lib/importMeter";

const onProductionHost = vi.hoisted(() => ({ value: false }));
vi.mock("@/lib/appEnvironment", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/appEnvironment")>()),
  isProductionRuntime: () => onProductionHost.value,
}));

afterEach(cleanup);

/** What the link field starts when this is pasted into it and submitted. */
function submit(pasted: string) {
  const onAddUrl = vi.fn();
  const onAddText = vi.fn();
  render(
    <ImportPanel
      items={[]}
      initialMode="url"
      onAddUrl={onAddUrl}
      onAddText={onAddText}
      onAddImageFiles={vi.fn()}
      onAddReadyRecipes={vi.fn(() => 0)}
    />,
  );
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: pasted } });
  fireEvent.submit(field.closest("form")!);
  const started = onAddUrl.mock.calls.length
    ? { url: onAddUrl.mock.calls[0][0] as string }
    : onAddText.mock.calls.length
      ? { text: true }
      : {};
  cleanup();
  return started;
}

describe("the link field", () => {
  // "RECIPE HERE: https://bit.ly/4idG4GX", copied whole out of a post, went to
  // the recipe-text reader instead of the link. A link with a few words round
  // it is a link: those words are the post's, not the recipe.
  it("imports the link out of a short caption around it", () => {
    const link = "https://bit.ly/4idG4GX";
    for (const pasted of [
      `RECIPE HERE: ${link}`,
      `Check this out!\n${link}`,
      `Made this last night, so good ${link} 😋`,
      `The recipe is here (${link}).`,
      `link in bio → ${link}`,
    ]) {
      expect(submit(pasted), pasted).toEqual({ url: link });
    }
  });

  it("still reads a pasted recipe as text, a link in it or not", () => {
    for (const pasted of [
      "Recipe from https://www.plainchicken.com/casserole/\nIngredients\n2 cups chicken\n1 can soup",
      "Mexican Picadillo Ingredients 1 lb ground beef (or ground turkey) 1 onion, diced, from https://example.com/picadillo",
      "Mexican Picadillo\nIngredients\n1 lb ground beef",
    ]) {
      expect(submit(pasted), pasted).toEqual({ text: true });
    }
  });

  it("still takes a plain link, and one that wrapped across lines", () => {
    expect(submit("https://bit.ly/4idG4GX")).toEqual({ url: "https://bit.ly/4idG4GX" });
    expect(submit("https://www.plainchicken.com/million-\ndollar-chicken-casserole/").url).toBeTruthy();
  });
});

describe("words typed in the link field", () => {
  // "pecan" became https://pecan, a valid address with no website behind it:
  // the cook was sent to the print page to be told, seconds later, that it
  // isn't a link (6 people, 2026-12-10 to 12-30).
  // Nothing on the page changed on the second press (2026-12-30, the first
  // report from lib/pressWatch.ts), so the button looked broken.
  it("answers a second press with the box still empty, on Link and on Text", () => {
    for (const mode of ["url", "text"] as const) {
      render(
        <ImportPanel items={[]} initialMode={mode} autoFocusUrl={false} onAddUrl={vi.fn()} onAddText={vi.fn()} onAddImageFiles={vi.fn()} onAddReadyRecipes={vi.fn(() => 0)} />,
      );
      const field = screen.getByRole("textbox");
      fireEvent.submit(field.closest("form")!);
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(document.activeElement).not.toBe(field);
      fireEvent.submit(field.closest("form")!);
      expect(document.activeElement, mode).toBe(field);
      cleanup();
    }
  });

  it("says so in the box instead of starting an import", () => {
    for (const typed of ["pecan", "fishpaellarecipe", ",,", "https://pecan"]) {
      expect(submit(typed), typed).toEqual({});
    }
    expect(submit("budgetbytes.com/pecan-pie")).toEqual({ url: "budgetbytes.com/pecan-pie" });
  });
});

describe("waking the import backend", () => {
  // A cook's first import of a visit waited a median 3.9s on the meter, and a
  // quarter hit its 5s limit, because nothing had called the function since it
  // was shut down for being idle; the link and photo parsers start cold the
  // same way, 2.7s and 4.3s (PostHog and timings, 2026-11-02). Showing an
  // import box wakes them, and so does coming back to the box after they may
  // have gone idle.
  it("wakes the meter and parsers when an import box shows, and again on a later touch", () => {
    onProductionHost.value = true;
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "cookpilot-bbecb");
    vi.useFakeTimers({ toFake: ["Date"] });
    const fetch = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response()));
    vi.stubGlobal("fetch", fetch);
    const woken = () => {
      const count = (name: string) => fetch.mock.calls.filter(([url]) => String(url).endsWith(`/${name}`)).length;
      return {
        meter: count("recipePrinterImportMeter"),
        link: count("recipePrinterParseRecipeFromURL"),
        photo: count("parseRecipeFromImages"),
      };
    };
    const panel = () =>
      render(
        <ImportPanel
          items={[]}
          onAddUrl={vi.fn()}
          onAddText={vi.fn()}
          onAddImageFiles={vi.fn()}
          onAddReadyRecipes={vi.fn(() => 0)}
        />,
      );
    try {
      resetImportUsageForTest();
      panel();
      expect(woken()).toEqual({ meter: 1, link: 1, photo: 1 });

      // Typing straight away: they're awake, nothing more is sent.
      fireEvent.focus(screen.getByRole("textbox"));
      expect(woken()).toEqual({ meter: 1, link: 1, photo: 1 });

      // Back to the box after long enough for them to have gone idle.
      vi.setSystemTime(Date.now() + 20 * 60 * 1000);
      fireEvent.pointerDown(screen.getByRole("textbox"));
      expect(woken()).toEqual({ meter: 2, link: 2, photo: 2 });
      cleanup();

      // A cook this browser knows is Pro never waits on the meter, but their
      // imports are parsed like anyone's.
      resetImportUsageForTest();
      markImportsUnlimited();
      panel();
      expect(woken()).toEqual({ meter: 2, link: 3, photo: 3 });
    } finally {
      cleanup();
      resetImportUsageForTest();
      onProductionHost.value = false;
      vi.useRealTimers();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});

describe("loading the recipe-apps code in the background", () => {
  // Leaving the home page while this was still downloading failed the load,
  // and nothing caught it: WebKit raised an uncaught ChunkLoadError on every
  // such exit (e2e work-survives, PR #261 and an Oct 30 run). The tab loads
  // its code again when it's opened, so a failed head start is nothing.
  it("lets a failed head start go quietly, whichever step fails", async () => {
    const uncaught: unknown[] = [];
    const onUncaught = (reason: unknown) => uncaught.push(reason);
    process.on("unhandledRejection", onUncaught);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      // Each case gets its own copy of the panel, so neither sees the other's
      // already-loaded code.
      const failures = {
        download: () => {
          throw new Error("ChunkLoadError: Loading chunk 4488 failed.");
        },
        "warm-up": () => ({
          RecipeAppsPanel: () => null,
          prewarmCookPilotImport: () => Promise.reject(new Error("network error")),
        }),
      };
      for (const [fail, recipeAppsModule] of Object.entries(failures)) {
        vi.resetModules();
        vi.doMock("@/components/import/RecipeAppsPanel", recipeAppsModule);
        const { ImportPanel: FreshImportPanel } = await import("@/components/ImportPanel");
        render(
          <FreshImportPanel
            items={[]}
            onAddUrl={vi.fn()}
            onAddText={vi.fn()}
            onAddImageFiles={vi.fn()}
            onAddReadyRecipes={vi.fn(() => 0)}
          />,
        );
        await vi.advanceTimersByTimeAsync(1_000);
        vi.useRealTimers();
        // Unhandled rejections are reported a turn after the promise settles.
        await new Promise((resolve) => setTimeout(resolve, 50));
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        cleanup();
        expect(uncaught, fail).toEqual([]);
      }
    } finally {
      vi.doUnmock("@/components/import/RecipeAppsPanel");
      vi.useRealTimers();
      process.off("unhandledRejection", onUncaught);
    }
  });
});

describe("pressing the tab you are on", () => {
  // A phone replay (Galaxy A13, Chrome, 2026-12-08) pressed the Link tab to
  // get into the box, every time. The press puts the cursor in the box and
  // brings the keyboard up, and the page lifts the box and its button above
  // the keyboard as it arrives. It only watched for one second, and on a slow
  // phone the keyboard takes longer than that (1.1s on the Pixel emulator), so
  // the box was left underneath the keyboard. However long the keyboard takes,
  // the page lifts the box while it still has the cursor, and stops once the
  // cook has left it.
  it("lifts the box above the keyboard whenever the keyboard arrives", () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response())));
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    const viewport = Object.assign(new EventTarget(), { height: 784, offsetTop: 0 });
    vi.stubGlobal("visualViewport", viewport);
    // Measured on the Pixel emulator: the box sits at 489-539 and its button
    // ends at 635 in a 784px page, which the keyboard shrinks to 471.
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const button = this.classList.contains("rp-import-submit");
      const [top, bottom] = button ? [587, 635] : [489, 539];
      return { top, bottom, left: 0, right: 300, width: 300, height: bottom - top, x: 0, y: top, toJSON: () => ({}) };
    });
    try {
      for (const [mode, tab] of [["url", "Link"], ["text", "Text"]] as const) {
        for (const keyboardAfter of [300, 1_200, 2_500]) {
          const label = `${tab} tab, keyboard after ${keyboardAfter}ms`;
          viewport.height = 784;
          scrollBy.mockClear();
          render(
            <ImportPanel
              items={[]}
              initialMode={mode}
              onAddUrl={vi.fn()}
              onAddText={vi.fn()}
              onAddImageFiles={vi.fn()}
              onAddReadyRecipes={vi.fn(() => 0)}
            />,
          );
          fireEvent.click(screen.getByRole("button", { name: tab }));
          const field = screen.getByRole("textbox");
          expect(document.activeElement, label).toBe(field);
          expect(scrollBy, label).not.toHaveBeenCalled();

          vi.advanceTimersByTime(keyboardAfter);
          viewport.height = 471;
          viewport.dispatchEvent(new Event("resize"));
          expect(scrollBy, label).toHaveBeenCalledTimes(1);

          // Out of the box, a later change of the visible area (a toolbar
          // sliding, the keyboard going) is not a reason to move the page.
          field.blur();
          viewport.height = 784;
          viewport.dispatchEvent(new Event("resize"));
          viewport.height = 471;
          viewport.dispatchEvent(new Event("resize"));
          expect(scrollBy, label).toHaveBeenCalledTimes(1);
          cleanup();
        }
      }
    } finally {
      cleanup();
      rect.mockRestore();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe("an import starts on its own", () => {
  const LINK = "https://www.plainchicken.com/million-dollar-chicken-casserole/";
  const photo = (name: string) => new File(["photo"], name, { type: "image/jpeg" });

  function panel() {
    URL.createObjectURL = vi.fn(() => "blob:photo");
    URL.revokeObjectURL = vi.fn();
    const started = { url: vi.fn(), text: vi.fn(), photos: vi.fn() };
    const { container } = render(
      <ImportPanel
        items={[]}
        workspace
        onAddUrl={started.url}
        onAddText={started.text}
        onAddImageFiles={started.photos}
        onAddReadyRecipes={vi.fn(() => 0)}
      />,
    );
    return { ...started, container };
  }
  const enter = (value: string, inputType?: string) =>
    fireEvent.input(screen.getByRole("textbox"), { target: { value }, ...(inputType ? { inputType } : {}) });

  it("starts a whole link that arrives at once, however the phone pastes it", () => {
    // Android's clipboard suggestion is typed in by the keyboard, not pasted.
    for (const inputType of ["insertFromPaste", "insertText", "insertCompositionText", "insertFromDrop"]) {
      for (const [pasted, link] of [
        [LINK, LINK],
        ["allrecipes.com/recipe/123/soup", "allrecipes.com/recipe/123/soup"],
        [`Check this out! ${LINK}`, LINK],
      ]) {
        const { url } = panel();
        enter(pasted, inputType);
        expect(url.mock.calls, `${inputType}: ${pasted}`).toEqual([[link]]);
        // Still on show while the next page opens.
        expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe(pasted);
        cleanup();
      }
    }
  });

  it("leaves everything else to the button, because an import is spent on it", () => {
    const cases: [string, string | undefined, string][] = [
      ["put back by the browser on Back or reload", undefined, LINK],
      ["undone", "historyUndo", LINK],
      ["cut down to a link", "deleteContentBackward", LINK],
      ["a site with no page", "insertFromPaste", "https://www.allrecipes.com/"],
      ["words", "insertFromPaste", "million dollar chicken casserole"],
      ["a recipe", "insertFromPaste", "Mexican Picadillo Ingredients 1 lb ground beef 1 onion"],
      ["two links", "insertFromPaste", `${LINK} https://example.com/soup`],
      ["two links run together", "insertFromPaste", "https://www.phttps://www.example.com/soup"],
    ];
    for (const [label, inputType, value] of cases) {
      const { url, text } = panel();
      enter(value, inputType);
      expect(url, label).not.toHaveBeenCalled();
      expect(text, label).not.toHaveBeenCalled();
      cleanup();
    }
    const { url } = panel();
    for (let end = 1; end <= LINK.length; end += 1) enter(LINK.slice(0, end), "insertText");
    expect(url, "typed").not.toHaveBeenCalled();
  });

  it("scans photos as soon as they are chosen, all of them together", () => {
    const { photos, container } = panel();
    fireEvent.click(screen.getByRole("button", { name: "Photo" }));
    const picker = container.querySelector('input[type="file"]')!;
    fireEvent.change(picker, { target: { files: [new File(["x"], "notes.zip", { type: "application/zip" })] } });
    expect(photos).not.toHaveBeenCalled();
    fireEvent.change(picker, { target: { files: [photo("page-1.jpg"), photo("page-2.jpg")] } });
    expect(photos).toHaveBeenCalledTimes(1);
    expect(photos.mock.calls[0][0].map((file: File) => file.name)).toEqual(["page-1.jpg", "page-2.jpg"]);
  });
});

/**
 * "Scan my photo" with no photo chosen answered "Please add an image to
 * start." 16 people pressed it 35 times in the 30 days to 2026-12-30, and 8
 * never imported a photo. The press opens the picker instead.
 */
describe("the photo button with no photo chosen", () => {
  const panel = (extra: Partial<React.ComponentProps<typeof ImportPanel>> = {}) => {
    const onAddImageFiles = vi.fn();
    render(
      <ImportPanel
        items={[]}
        initialMode="image"
        onAddUrl={vi.fn()}
        onAddText={vi.fn()}
        onAddImageFiles={onAddImageFiles}
        onAddReadyRecipes={vi.fn(() => 0)}
        {...extra}
      />,
    );
    const input = screen.getByLabelText("Choose recipe photos or a PDF") as HTMLInputElement;
    const opened = vi.spyOn(input, "click");
    return { input, opened, onAddImageFiles };
  };

  it.each([{ surface: "home", workspace: true }, { surface: "elsewhere", workspace: false }])(
    "opens the picker in the same press ($surface)",
    ({ workspace }) => {
      const { opened, input } = panel({ workspace });
      fireEvent.click(document.querySelector("button[type=submit]")!);
      expect(opened).toHaveBeenCalledOnce();
      // Closing it with nothing chosen is not a mistake.
      fireEvent(input, new Event("cancel", { bubbles: true }));
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it("opens it from the Add dialog's own button, which then stays open", () => {
    const commitRef: ImportCommitRef = { current: null };
    const { opened } = panel({ commitRef, hideSubmit: true });
    let closes: boolean | Promise<boolean> | undefined;
    act(() => {
      closes = commitRef.current?.commit();
    });
    expect(opened).toHaveBeenCalledOnce();
    expect(closes).toBe(false);
  });

  it("still says why a file it can't read was turned away", () => {
    const { input, onAddImageFiles } = panel();
    fireEvent.change(input, { target: { files: [new File(["x"], "notes.docx", { type: "application/msword" })] } });
    expect(screen.getByRole("alert")).not.toBeNull();
    expect(onAddImageFiles).not.toHaveBeenCalled();
  });
});
