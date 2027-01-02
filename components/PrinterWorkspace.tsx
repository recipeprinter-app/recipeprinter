"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ImportPanel } from "@/components/ImportPanel";
import { HolidayCookbookBanner } from "@/components/HolidayCookbookBanner";
import { CookbookIntro } from "@/components/CookbookIntro";
import { useHomeKind, type ImportKind } from "@/components/HomeKind";
import { useQueue } from "@/lib/queue";
import { useProjectMeta } from "@/lib/project";
import { notePaprikaLeadImport } from "@/lib/paprikaLead";
import { fileProjectLocally } from "@/lib/localProjects";
import { withReplaceIntent } from "@/lib/withReplaceIntent";
import { accountHoldsWorkingCopy, forgetWorkingBase } from "@/lib/workingBase";
import { purchaseReturnPath } from "@/lib/purchaseAfterSignIn";
import { stashPendingImport, type PendingImport } from "@/lib/pendingImport";
import { imageSource, validateImageFiles } from "@/lib/imageImport";
import { track } from "@/lib/analytics";
import { nextPaint } from "@/lib/nextPaint";
import { readCookPilotWasSignedIn } from "@/lib/cookPilotSession";
import { navigateAfterOverlayHistory } from "@/lib/useBackDismiss";
import { OpeningStatus } from "@/components/OpeningStatus";
import { holdSavedTiles } from "@/lib/savedWorkPlace";
import { SavedWorkWaiting } from "@/components/SavedWorkWaiting";
import { retryChunkLoad } from "@/lib/retryChunkLoad";
import type { CookbookChoice } from "@/components/WhichCookbookDialog";
import type { ImportMethod, ImportTab, PrintProjectSummary, QueueItem } from "@/types/recipe";
import { countsAsImport, handoffDedupeInput, refuseImportIfSpent } from "@/lib/importMeter";

const WhichCookbookDialog = dynamic(
  () => retryChunkLoad(() => import("@/components/WhichCookbookDialog")).then((m) => m.WhichCookbookDialog),
  { ssr: false, loading: OpeningStatus },
);

/** After the page, which most people open to print something new. Outlines
    hold its place, and it is simply missing if it can't load. */
const SavedWorkCard = dynamic(
  () =>
    retryChunkLoad(() => import("@/components/SavedWorkCard")).then(
      (m) => m.SavedWorkCard,
      () => () => null,
    ),
  {
    ssr: false,
    loading: () => <SavedWorkWaiting />,
  },
);

/** How long Start a cookbook waits to learn which cookbooks this cook has.
    Past it, a new one opens, the way it does for everyone else. */
const COOKBOOKS_WAIT_MS = 4_000;

/**
 * The front door: the box you put a recipe into, and nothing else.
 *
 * It used to be the box AND the print list, with a count over it, a Clear all
 * in a menu beside it, a remove on every row and a fixed tray on mobile. Every
 * one of those said the same thing — this page holds your stuff, it waits for
 * you — and the code meant the opposite. Arriving here FILES the project and
 * releases it (see the effect below), deliberately, so a page advertising a
 * queue it is about to put away could not be made to read straight. Two groups
 * of cooks were reading it two ways, and the ones who read "cart" pressed Back
 * for recipe two and found an empty page.
 *
 * The clear stays. What goes is the cart around it, and once the cart is gone
 * the clear stops being perceptible at all: a front door being empty is just
 * what front doors are.
 *
 * The other half is where an import lands. Adding used to happen here and
 * looking at the result happened on /print, so verifying each recipe — which is
 * what people actually do, one at a time, after each import — cost a round trip
 * per recipe. So this hands off: whatever gets pasted, dropped or picked here is
 * stashed and finished on /print, where the printable card is, and /print grew
 * a paste field at the end of its rail so recipe two never has to come back.
 *
 * Handing the payload over rather than importing it here is also what keeps
 * this safe. `useQueue` is per-instance React state with no cross-instance sync
 * (see `isOursToAwait` on the print page), so a parse STARTED here would finish
 * inside this unmounted hook's closure and /print's copy would never hear about
 * it. Nothing here starts one. The stash is the same carrier the SEO landing
 * pages have always used, so this is one mechanism, not a second.
 *
 * Split out from the homepage so the page itself can stay a server component:
 * all the marketing, FAQ and structured-data content around this renders as
 * static HTML for search engines and a fast first paint. This file is
 * deliberately free of Firebase for the same reason.
 */
export function PrinterWorkspace({
  initialImportMode = "url",
  importSubmitLabel = "Make it printable",
}: {
  initialImportMode?: ImportTab;
  /**
   * The submit button's words. Same as the SEO capture blocks use, because it
   * is the same act on a different doorstep.
   *
   * "Add" was the question the cart model answered wrong: add to WHAT? But
   * naming the thing you get is harder than it looks, because this one button
   * serves four sources and every noun is wrong for some of them. "Cards"
   * promises 4x6 and hands over a Letter page, which is the default size.
   * "Recipes", plural, is what a library pick produces and not what a pasted
   * link does. Naming the ACT instead is true of one recipe and forty, at
   * either size, and in a cookbook.
   */
  importSubmitLabel?: string;
}) {
  const router = useRouter();
  const { items, hydrated, clear } = useQueue();
  const { meta, hydrated: metaHydrated, startNewProject } = useProjectMeta();
  const [handoffError, setHandoffError] = useState<string | null>(null);
  /** A handoff is on its way to /print, so the submit wears a spinner instead
      of its arrow. Stays true for the rest of this page's life — see `handoff`. */
  const [opening, setOpening] = useState(false);
  /** The project they left is filed, so the card below can name it. */
  const [settled, setSettled] = useState(false);
  /** Set from the first moment of a handoff, before `opening` can render. A
      paste starts one on its own, and the button is often pressed right after
      it out of habit. */
  const handingOffRef = useRef(false);
  // Shared with the page around it, which changes with the tab too.
  const { kind: importKind } = useHomeKind();
  useLayoutEffect(() => holdSavedTiles(importKind), [importKind]);
  const leftCookbookRef = useRef(false);
  /** This load is the end of a purchase's sign-in, already sent back to it. */
  const sentBackRef = useRef(false);
  const warmedRef = useRef(false);
  /** A signed-in cook's cookbooks, being read (`myCookbooks`). */
  const cookbooksRef = useRef<Promise<PrintProjectSummary[]> | null>(null);
  /** The books listed in "Which cookbook?", while it is open. */
  const [choosing, setChoosing] = useState<PrintProjectSummary[] | null>(null);

  /**
   * Coming home means you finished with what you were working on, so this page
   * starts clean — but the project gets FILED on the way out, not thrown away.
   *
   * This applies to card jobs now, not only cookbooks. Releasing the project id
   * as well as the list is the point: whatever gets imported next is a NEW
   * project rather than another edit of the last one. It also settles what home
   * is for — it used to show a cookbook's recipes under "Ready to print" with a
   * Preview button that walked straight back into the book, which was a second
   * door into one document and a bound book dressed up as loose cards.
   *
   * The cost used to be that the round trip home → preview → home did not
   * preserve the queue, so you could not come back here to add one more recipe
   * to the job you were just previewing. That cost is gone rather than
   * accepted: there is no round trip to make any more, because adding happens
   * on /print now, at the end of the rail.
   *
   * This is the fallback path — the browser Back button, a bookmark, a fresh
   * tab. It files to the device only, because this page is deliberately free of
   * Firebase (it is the statically prerendered homepage) and loading an auth
   * SDK here to write one document would put it on every visitor's first paint.
   * A signed-in cook who clicks the logo is saved to their account by the
   * workspace itself before it navigates; one who arrives by any other route is
   * filed locally here and adopted into the account on the next save.
   *
   * What that release used to skip is the filing. It cleared the queue and the
   * meta — including the durable localStorage recovery mirror underneath both —
   * so for anyone whose book was not already in an account, "go back to add
   * another recipe" deleted the book. Signed out, autosave never runs (see
   * `autosaveEnabled` on the print page) and signed-out purchase is explicitly
   * supported, so that included books people had paid for. And because the
   * trigger is this page MOUNTING with `cookbookMode` set, not any click, it
   * also fired on a fresh tab: the recovery mirror would faithfully restore the
   * book, and then this would delete it.
   *
   * So write the document to the on-device shelf first (lib/localProjects), and
   * only release the working copy once it is filed. The homepage is just as
   * clean, "one place to manage the book" still holds — that place is
   * /projects, which now lists on-device books beside account ones — and
   * nothing is destroyed. A book already saved to the account is filed too and
   * swept on the next library load, which is cheaper than trying to work out
   * here whether the account has it.
   *
   * If the shelf cannot be written to at all (private mode, quota), keep the
   * working copy rather than release it: a slightly confusing homepage is a far
   * better failure than a deleted cookbook.
   *
   * Waits on both hydrations so the reset can't race the rehydrate and land on
   * a queue that is only momentarily empty.
   */
  useEffect(() => {
    if (leftCookbookRef.current || sentBackRef.current) return;
    // Not a visit home: a sign-in redirect, made in the middle of a purchase
    // somewhere else, came back here. Send them back to finish it, and leave
    // the book alone, because it is what they are paying for.
    const purchasePage = purchaseReturnPath();
    if (purchasePage) {
      sentBackRef.current = true;
      router.replace(purchasePage);
      return;
    }
    if (!hydrated || !metaHydrated) return;
    const hasPrintable = items.some((item) => item.status === "ready" && item.recipe);
    // A project with recipes is filed before it is released, and a shelf that
    // can't be written to (private mode, quota) means we keep the working copy
    // instead. `leftCookbookRef` is only raised once the release actually
    // happens — raising it before the attempt would turn one failed write, or
    // one render where the queue hadn't landed yet, into a project that is
    // never filed AND never released.
    //
    // An empty project has nothing to file and nothing to lose, so it just
    // releases.
    // A book the account already holds as it is loses nothing by being
    // released, even when it is too big for the shelf.
    const filedId = fileProjectLocally(items, meta);
    if (hasPrintable && !filedId && !accountHoldsWorkingCopy(meta.projectId)) return;
    // A one-recipe card project set aside for a new import may be someone
    // replacing it by hand: if they delete it from Projects too, /print offers
    // Change recipe (lib/replaceIntent).
    const filedRecipeIds = items.filter((item) => item.status === "ready" && item.recipe).map((item) => item.id);
    if (filedId && !meta.cookbookMode && !meta.stashedCookbook && filedRecipeIds.length === 1) {
      const entry = { kind: "set_aside" as const, at: Date.now(), projectId: filedId, recipeIds: filedRecipeIds };
      withReplaceIntent((intent) => intent.recordReplaceEntry(entry));
    }
    leftCookbookRef.current = true;
    clear();
    startNewProject();
    // Which project it was, too: the next person here may not be its cook.
    forgetWorkingBase();
    setSettled(true);
  }, [hydrated, metaHydrated, meta, items, clear, startNewProject, router]);

  /**
   * Start fetching the print page the moment someone touches the importer.
   *
   * The one real cost of handing off is that /print is the heavier page: this
   * one is statically prerendered and free of Firebase, and that one is
   * neither. Warming it on first interaction spends the download while the cook
   * is still typing rather than after they press the button. On interaction
   * rather than on mount, because plenty of people who load the home page never
   * import anything, and pre-loading the whole app for all of them to save a
   * second for some of them is the wrong trade.
   */
  function warmWorkspace() {
    if (importKind === "cookbook") void myCookbooks();
    if (warmedRef.current) return;
    warmedRef.current = true;
    router.prefetch("/print");
  }

  /**
   * This cook's cookbooks, or none: signed out, no books, or they couldn't be
   * read in time. Someone who has never signed in here loads nothing for it.
   */
  function myCookbooks(): Promise<PrintProjectSummary[]> {
    if (!readCookPilotWasSignedIn()) return Promise.resolve([]);
    cookbooksRef.current ??= import("@/lib/myCookbooks")
      .then(({ loadMyCookbooks }) => loadMyCookbooks())
      .catch(() => [])
      .then((cookbooks) => {
        // Read again next time, in case they've signed in since.
        if (cookbooks.length === 0) cookbooksRef.current = null;
        return cookbooks;
      });
    const late = new Promise<PrintProjectSummary[]>((resolve) => setTimeout(() => resolve([]), COOKBOOKS_WAIT_MS));
    return Promise.race([cookbooksRef.current, late]);
  }

  /**
   * Hand the payload to /print and go there.
   *
   * Unlike the SEO capture blocks, a failed stash does NOT navigate anyway.
   * There the alternative was stranding someone on a marketing page; here it
   * would mean walking them to an empty print page having quietly dropped the
   * link they just pasted. Staying put, with a sentence saying so, is the
   * better failure.
   */
  async function handoff(
    payload: PendingImport,
    kind: ImportKind = importKind,
  ) {
    if (handingOffRef.current) return;
    handingOffRef.current = true;
    // Out of free imports: the upgrade dialog opens here, and nothing is
    // stashed or navigated to. Every card import counts, a recipe-app pick
    // included, and the same 10 cover books too (lib/importMeter.ts
    // `meterGateFor`).
    if (
      countsAsImport(payload) &&
      (await refuseImportIfSpent(handoffDedupeInput(payload)))
    ) {
      handingOffRef.current = false;
      // The photo path sets this before it gets here.
      setOpening(false);
      return;
    }
    setHandoffError(null);
    setOpening(true);
    await send(payload, kind);
  }

  /**
   * Start a cookbook, on the Cookbook tab. Someone who already has cookbooks
   * often came back to work on one, so they're asked which. The Print recipes
   * tab never asks: they came to print (Amelia, 2026-12-30).
   */
  async function startCookbook() {
    if (handingOffRef.current) return;
    handingOffRef.current = true;
    setHandoffError(null);
    setOpening(true);
    const cookbooks = await myCookbooks();
    if (cookbooks.length === 0) {
      await send({ kind: "empty" }, "cookbook");
      return;
    }
    track("add_to_cookbook_shown", { cookbooks: cookbooks.length });
    setChoosing(cookbooks);
  }

  /** The answer to "Which cookbook?". Null when it was closed: they stay here. */
  function answerCookbook(choice: CookbookChoice | null) {
    if (!choosing) return;
    setChoosing(null);
    track("add_to_cookbook_chosen", { choice: choice?.to ?? "closed", cookbooks: choosing.length });
    if (!choice) {
      handingOffRef.current = false;
      setOpening(false);
    } else if (choice.to === "new") void send({ kind: "empty" }, "cookbook");
    else void open(`/print?project=${encodeURIComponent(choice.projectId)}`);
  }

  /** The cookbook on the card below, opened. False while something else is already opening. */
  function openSaved(page: string): boolean {
    if (handingOffRef.current) return false;
    handingOffRef.current = true;
    void open(page);
    return true;
  }

  /** Stashes the payload for /print and goes there. */
  async function send(payload: PendingImport, kind: ImportKind) {
    // Stamps the choice onto the project /print is about to open — the same
    // `cookbookIntent` carrier "New cookbook" already uses from the library
    // (see `startNewProject`'s own doc comment for why nothing but this
    // survives the trip). Safe to remint here: this project is still empty,
    // nothing has been added to it yet, so replacing its id costs nothing.
    // Left alone for the Recipe cards tab — the id this page already minted
    // on mount is exactly what a recipe-cards import should land in.
    if (kind === "cookbook") startNewProject({ cookbook: true });
    // Counted here rather than where the parse starts: by then every import in
    // the product looks like it happened on /print. See `recipe_import_submitted`.
    track("recipe_import_submitted", { surface: "home", source: sourceOf(payload) });
    if (!(await stashPendingImport(payload))) {
      handingOffRef.current = false;
      setOpening(false);
      setHandoffError("We couldn't open that recipe. Please try again.");
      return;
    }
    // "empty" is a book started with nothing in it, not an import.
    if (payload.kind !== "empty") notePaprikaLeadImport(sourceOf(payload));
    await open("/print");
  }

  /** Goes to `page`, with the button's spinner showing. */
  async function open(page: string) {
    // Let the button's spinner reach the screen before the navigation takes the
    // thread. Measured on a production build: from this click to a recipe card
    // on /print, the browser painted ZERO frames — React committed, Next
    // resolved the route and the whole tree mounted in one unbroken run of the
    // main thread. So the button could not look pressed however it was styled,
    // and every millisecond of that gap read as a dead button rather than as
    // work happening. One frame is the whole fix, and one frame is what it
    // costs.
    await nextPaint();
    // After the dialog's own history entry is gone, or its pop would cancel this.
    navigateAfterOverlayHistory(() => router.push(page));
    // Deliberately not cleared. `router.push` is a client navigation, so this
    // component stays mounted and visible until /print has rendered — turning
    // the spinner off here would put the arrow back under the cursor for the
    // rest of the wait, which is the state this exists to replace.
  }

  /** The payload's import method, for the handoff event above. */
  function sourceOf(payload: PendingImport): ImportMethod {
    if (payload.kind === "url") return "url";
    if (payload.kind === "text") return "text";
    if (payload.kind === "images" || payload.kind === "imageFiles") return "image";
    if (payload.kind === "empty") return "manual";
    // A library pick is whatever library it came from, and a batch is never
    // mixed: the picker that produced it only reads one source.
    return payload.recipes[0]?.method ?? "manual";
  }

  function handleAddUrl(url: string) {
    void handoff({ kind: "url", url });
  }

  function handleAddText(text: string) {
    void handoff({ kind: "text", text });
  }

  /** Already-parsed recipes from a library picker: CookPilot, a Paprika file. */
  function handleAddReadyRecipes(recipes: QueueItem[]): number {
    if (recipes.length === 0) return 0;
    void handoff({ kind: "ready", recipes });
    return recipes.length;
  }

  /**
   * Photos are decoded here and handed over as data URLs, the way the SEO
   * capture blocks do it. The queue's own `addImageFiles` would start the read
   * AND the parse inside this hook, and the parse is the half that must not
   * begin on a page that is about to unmount.
   */
  function handleAddImageFiles(files: File[], label: string) {
    setHandoffError(null);
    setOpening(true);
    /**
     * Check, then go. The decode does not happen here any more.
     *
     * It used to: `prepareImageDataUrls` downscaled every file and ran libheif
     * over any HEIC, and only then was the navigation allowed to start. So the
     * slowest handoff in the product was spent entirely on the page the cook
     * was leaving, showing a spinner on a button and nothing else — no photo
     * names, no per-file progress, no workspace. /print has all of that and was
     * kept waiting for it.
     *
     * What has to happen before leaving is the DETERMINATION, not the work:
     * `validateImageFiles` answers format, count, zero-byte, per-file and total
     * size synchronously, which is everything that could send the cook back to
     * this box to choose different files. Anything it passes is importable, so
     * the files go over as they are and `addImageFiles` on /print does the
     * decoding where it can be watched.
     *
     * The post-decode size check (a photo still too large after resizing) moves
     * with the decode, and lands as a normal import failure on the recipe's own
     * row rather than as a sentence under a button on a page nobody is on.
     */
    const validationError = validateImageFiles(files);
    if (validationError) {
      setOpening(false);
      setHandoffError(validationError.message);
      return;
    }
    void handoff({ kind: "imageFiles", files, label: label || imageSource(files) });
  }

  return (
    <div className="rp-printer-workspace rp-printer-workspace--landing">
      {choosing && (
        <WhichCookbookDialog
          cookbooks={choosing}
          onChoose={answerCookbook}
          onClose={() => answerCookbook(null)}
        />
      )}
      {/* The Cookbook tab is not an import box: it says what a book is and
          opens an empty one, and recipes go in from inside the book. */}
      {importKind === "cookbook" ? (
        <div onPointerDownCapture={warmWorkspace} onFocusCapture={warmWorkspace}>
          <CookbookIntro
            busy={opening}
            onStart={() => void startCookbook()}
          />
          {handoffError && (
            <p className="field-error mt-cp-3" role="alert">
              {handoffError}
            </p>
          )}
        </div>
      ) : (
      /* Warmed on the first touch anywhere in the panel, which covers typing,
          dropping a photo and opening a library alike — see `warmWorkspace`. */
      <div
        className="rp-workspace-import"
        onPointerDownCapture={warmWorkspace}
        onFocusCapture={warmWorkspace}
      >
        <ImportPanel
          /* Always empty, and that is the point: this page holds no print list,
             so nothing can be marked as already added and every import source
             stays on show. */
          items={[]}
          workspace
          initialMode={initialImportMode}
          submitLabel={importSubmitLabel}
          submitBusy={opening}
          onAddUrl={handleAddUrl}
          onAddImageFiles={(files, label) => void handleAddImageFiles(files, label)}
          onAddText={handleAddText}
          onAddReadyRecipes={handleAddReadyRecipes}
        />
        {handoffError && (
          <p className="field-error mt-cp-3" role="alert">
            {handoffError}
          </p>
        )}
      </div>
      )}
      {settled ? <SavedWorkCard kind={importKind} onOpen={openSaved} onWarm={warmWorkspace} /> : <SavedWorkWaiting />}
      {/* Starts an empty book from the Recipe cards tab, so it reaches
          `handoff` as a cookbook. Not under the Cookbook tab, which already is
          this pitch. */}
      {importKind !== "cookbook" && (
      <HolidayCookbookBanner
        busy={opening}
        onWarm={warmWorkspace}
        onStart={() => {
          if (opening) return;
          void handoff({ kind: "empty" }, "cookbook");
        }}
      />
      )}
    </div>
  );
}
