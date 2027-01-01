"use client";

import { useBookKindWords } from "@/lib/bookKind";
import type { PlanId, Place } from "@/lib/access/plans";
import { headerUpgradeShown, TOPBAR_IN_BOOK_TRIGGER } from "@/lib/upgradeOffer";

/**
 * The print page's header controls (the `header` feature,
 * docs/print-architecture.md; roadmap Initiative 1, A-3): the save control on
 * desktop and phone with its sign-in intro, the More menu, and the Pro upgrade
 * button. Moved out of the page unchanged; no effects.
 */
import { SAVE_FAILURES, SAVE_STATUS_LABEL } from "@/components/AccountControl";
import { datedCardsTitle, isSingleRecipe, projectDisplayTitle, recipeCardsTitle, signedOutProjectTitle } from "@/lib/project";
import { track } from "@/lib/analytics";
import { CrownIcon, ICON_SIZE } from "@/components/icons";
import { type FoldedSave, PrintMoreMenu } from "@/components/print/PrintMoreMenu";
import { ProjectTitle } from "@/components/print/ProjectTitle";
import { SaveCloudButton } from "@/components/print/SaveCloudButton";
import { User } from "firebase/auth";
import { useBookIdentityStore, usePageDialogsStore, usePrintJobStore, useProjectMetaStore, useSaveStateStore } from "@/app/print/state/stores";

export interface HeaderControlsDeps {
  cookbookMode: boolean;
  handleRetrySave: () => void;
  savedToProfile: boolean;
  cookPilotUser: User | null;
  handleSaveProject: (projectIdOverride?: string) => Promise<void>;
  /** Save pressed on an empty card job: open Add recipe instead. */
  onNothingToSave?: () => void;
  recipeCount: number;
  makeCookbookOffered: boolean;
  openPrintAsCards: (ids?: string[]) => void;
  openMakeCookbook: () => void;
  editHistory: { undo: () => boolean; redo: () => boolean; canUndo: boolean; canRedo: boolean; };
  /** The plan the account is on (lib/access/plans.ts `planOf`). */
  currentPlan: PlanId;
  /** Cards, or this book and whether it's bought (lib/access/plans.ts). */
  place: Place;
  saleLive: boolean;
  openProUpgradeDialog: (trigger: string) => void;
}

export function useHeaderControls({ cookbookMode, handleRetrySave, savedToProfile, cookPilotUser, handleSaveProject, onNothingToSave, recipeCount, makeCookbookOffered, openPrintAsCards, openMakeCookbook, editHistory, currentPlan, place, saleLive, openProUpgradeDialog }: HeaderControlsDeps) {
  const { say } = useBookKindWords();
  // Read from the print page's stores (app/print/state/stores.tsx).
  const { cookPilotLoginReason } = usePageDialogsStore();
  // Read from the print page's stores (app/print/state/stores.tsx).
  const { saveStatus } = useSaveStateStore();
  const { lastSavedAt } = useBookIdentityStore();
  // Read from the print page's stores (app/print/state/stores.tsx).
  const { items } = usePrintJobStore();
  const projectMeta = useProjectMetaStore();
  /** The recipe's own name while it is the only one here, or while the first is
      still being read. Null for a project, which has a name of its own. */
  const arriving = !cookbookMode && recipeCount === 0 && items?.length === 1;
  const recipeName =
    arriving || isSingleRecipe({ cookbookMode, recipeCount })
      ? items?.find((item) => item.recipe)?.recipe?.title?.trim() || (arriving ? "Your recipe" : "Untitled recipe")
      : null;
  /* The Recipe cards / Cookbook segmented control lived here and is gone.
     It put a MODE control where navigation goes, and once the header started
     naming the open document the two answered "where am I?" differently — a
     book called "Grandma's Book" with a switch beside it insisting the answer
     was "Cookbook". Worse, a segmented control implies two views of one thing,
     and a free print job and a paid document with a cover, chapters and an
     owner are not that.

     Both halves are now what they always were — actions — and live with the
     other actions in the print panel: the kind control creates, "Print as
     recipe cards instead" leaves. Creating a SEPARATE book is "New cookbook" in
     the library. The header is left to say which document you're in and let you
     get back to the rest of them. */

  /** What the sign-in dialog says above its form when the save cloud opened
      it: what is being saved, and that it keeps saving after. Anything else
      keeps the dialog's own wording. */
  function signInIntro(): { title: string; body: string } | undefined {
    if (cookPilotLoginReason !== "save") return undefined;
    return cookbookMode
      ? {
          title: say("Sign in to save your cookbook"),
          body: "Open it again on any device.",
        }
      : recipeName !== null
        ? { title: "Sign in to save your recipe", body: "Open it again on any device." }
        : {
            title: "Sign in to save your recipe cards",
            body: "Open them again on any device.",
          };
  }
  /**
   * How this project stands — shared by the desktop header and the mobile
   * topbar (see PrintDeck.tsx) so the two can't drift into reporting save
   * state differently.
   *
   * One cloud icon, the same on both layouts (Amelia, 2026-11-22):
   *
   * - a failure: the words as a button that retries, in the error colour,
   *   in the cloud's place, because it has to be read without pressing;
   * - not saved: a cloud with an arrow going up into it. Pressing it saves (signed in)
   *   or opens sign-in (signed out); from then on autosave owns the project;
   * - saving: the spinner in the same spot;
   * - saved: a cloud with a check, which says "Changes saved" and when.
   *
   * What is kept without pressing is unchanged: from the second recipe, and
   * from the start for a cookbook, a signed-in cook's job saves on its own
   * (`keptAutomatically`). One recipe on its own does once the cook changes
   * something about it; only opened or printed, it waits for the cloud.
   */
  // `size` is the bar it is drawn in: `SiteHeader`'s 32px controls, the same
  // as the homepage's header (Amelia, 2026-10-11), or the phone bar's 30px.
  function renderSaveControl(size: "header" | "compact" = "compact") {
    if (saveStatus) {
      // A button only when there is something to retry — a focusable
      // control that does nothing when activated is worse than plain text.
      if (SAVE_FAILURES.has(saveStatus)) {
        return (
          <button
            type="button"
            className="rp-save-state rp-save-state--failed"
            onClick={handleRetrySave}
            aria-live="polite"
          >
            {SAVE_STATUS_LABEL[saveStatus]}
          </button>
        );
      }
    }
    const state = saveStatus === "saving" ? "saving" : savedToProfile ? "saved" : "unsaved";
    return (
      <SaveCloudButton
        state={state}
        savedAt={lastSavedAt}
        recipe={recipeName !== null}
        signedIn={Boolean(cookPilotUser)}
        // Signed out, an empty job still gets its door to sign-in; signed in,
        // an empty card job has nothing to write, so the press opens Add
        // recipe rather than sitting disabled. A cookbook always has a book.
        onSave={() =>
          Boolean(cookPilotUser) && !cookbookMode && !items?.length ? onNothingToSave?.() : void handleSaveProject()
        }
        size={size}
        // Beside the name in the header, no box (Amelia, 2026-12-19).
        bare={size === "header"}
      />
    );
  }
  /**
   * The middle of the desktop top bar (Amelia, 2026-12-19), for recipe cards
   * and cookbooks: the project's name, always (never blank: Amelia,
   * 2027-01-01), which one click or tap renames in place (ProjectTitle,
   * 2026-12-20), and the save cloud to its right. A failed save's retry words
   * sit there too. Signed out, the cloud asks them to sign in to save it, and
   * so does renaming it (Amelia, 2026-12-21).
   *
   * One recipe on its own isn't a project: its name, and nothing to rename or
   * count, until a second joins it (`isSingleRecipe`).
   */
  function renderProjectCenter() {
    return (
      <div className="rp-project-center">
        {recipeName !== null ? (
          <span className="rp-project-title rp-project-title--recipe" title={recipeName}>{recipeName}</span>
        ) : (
          <ProjectTitle name={projectName()} onRename={renameProject} onClear={clearProjectName} />
        )}
        {/* How many recipes, beside the name, cards and cookbooks alike
            (Amelia, 2026-12-22): a quiet badge, not a heading. */}
        {recipeName === null && recipeCount > 0 && (
          <span className="rp-project-count">{recipeCount === 1 ? "1 recipe" : `${recipeCount} recipes`}</span>
        )}
        {renderSaveControl("header")}
      </div>
    );
  }
  function projectName() {
    if (!cookPilotUser) return signedOutProjectTitle(projectMeta.meta, items ?? []);
    return projectDisplayTitle(
      projectMeta.meta,
      datedCardsTitle(items ?? [], projectMeta.meta.cookbookMode) ??
        items?.find((item) => item.recipe)?.recipe?.title ??
        (projectMeta.meta.cookbookMode ? undefined : recipeCardsTitle(Date.now())),
    );
  }
  /** Recipe cards' name taken out: back to the one they start with. A
      cookbook's stays as it was. */
  const clearProjectName =
    !cookbookMode && projectMeta.meta.projectTitle?.trim() ? () => projectMeta.setProjectTitle(undefined) : undefined;
  function renameProject(name: string) {
    projectMeta.setProjectTitle(name);
    track("project_renamed", { from: "project", kind: cookbookMode ? "cookbook" : "printProject" });
    // Signed out, a name is only worth giving to something kept: the name
    // stays, and the save cloud's own ask follows, to sign in and save it
    // (Amelia, 2026-12-21).
    // The same signed in, for a card not saved yet.
    if (!cookPilotUser || (!savedToProfile && items?.length)) void handleSaveProject();
  }
  /** Whole-job actions the "⋯" holds besides folded undo and redo. */
  const printAsCardsOffered = cookbookMode && recipeCount > 0;
  /**
   * The header's "⋯" (`PrintMoreMenu`): Make a cookbook, Print as recipe
   * cards, and on a phone, undo and redo when they don't fit. Only drawn when
   * it has one of those to hold; saving is the cloud beside it.
   */
  function renderMoreMenu(size: "header" | "compact", historyFolded = false, save?: FoldedSave) {
    if (!save && !historyFolded && !printAsCardsOffered && !makeCookbookOffered) return null;
    return (
      <PrintMoreMenu
        size={size}
        save={save}
        printAsCards={printAsCardsOffered ? () => openPrintAsCards() : undefined}
        makeCookbook={makeCookbookOffered ? openMakeCookbook : undefined}
        history={
          historyFolded
            ? {
                canUndo: editHistory.canUndo,
                canRedo: editHistory.canRedo,
                onUndo: editHistory.undo,
                onRedo: editHistory.redo,
              }
            : undefined
        }
      />
    );
  }
  /**
   * The phone bar's save: inside the "⋯", for recipe cards and cookbooks
   * (Amelia, 2026-12-16): the project's name (one tap renames it), then Save
   * (or Sign in to save) until there is a copy in Projects, and "Changes
   * saved" after. A failed save stays in the bar beside it, because it has to be
   * read without pressing.
   */
  function renderPhoneSaveControl(historyFolded: boolean) {
    const failed = Boolean(saveStatus && SAVE_FAILURES.has(saveStatus));
    const state = saveStatus === "saving" ? "saving" : savedToProfile ? "saved" : "unsaved";
    return (
      <>
        {failed && renderSaveControl("compact")}
        {renderMoreMenu("compact", historyFolded, failed ? undefined : {
          state,
          onSave: () => void handleSaveProject(),
          signedIn: Boolean(cookPilotUser),
          // As the cloud: signed out, an empty job still gets its door to
          // sign-in; signed in, an empty card job has nothing to write.
          disabled: Boolean(cookPilotUser) && !cookbookMode && !items?.length,
          savedAt: lastSavedAt,
          recipeName,
          name: projectName(),
          onRename: renameProject,
          onClear: clearProjectName,
        })}
      </>
    );
  }
  /**
   * The one place Pro is offered as a product, not as a lock icon on
   * whichever control a cook happened to reach first.
   *
   * Every other Pro touchpoint (a theme tile's crown, "Add more recipes"
   * turning gold, the size picker) marks something ELSE as gated — which
   * teaches "this one thing needs Pro," not "Pro is a thing I could just
   * go get." This button is reachable the same way regardless of what a
   * cook is doing when they think of it, which is the only way "anytime"
   * actually holds. Reuses the exact same dialog and `openProUpgradeDialog`
   * every gated control already opens, so nothing here is a second upgrade
   * flow — only a second door into the one that exists. Hidden once Pro
   * is actually active; the point is to be found, not to nag someone who
   * already bought it.
   *
   * Before Studio, also hidden in cookbook mode. Pro and cookbook are two separate
   * purchases — `computeProLocks` already waives every theme, card-size and
   * multi-recipe gate the moment `cookbookMode` is true, so there is nothing
   * left in here for Pro to unlock. A cook who owns neither would otherwise
   * see an "Upgrade to Pro" door standing open in a room where nothing is
   * actually locked.
   */
  function renderProUpgradeButton(size: "header" | "compact" = "compact") {
    // The button is a plain "Upgrade" (Amelia, 2026-12-10)
    // into a dialog that offers the plans that fit (lib/upgradeOffer.ts):
    // Pro and Studio for a free account, on cards or in a book (a book now
    // has something to unlock); Studio for a Pro member making a book; and
    // nothing for a Studio member.
    // Never inside a book they've bought: see `headerUpgradeShown`.
    if (!headerUpgradeShown(currentPlan, place)) return null;
    const topbarTrigger = cookbookMode ? TOPBAR_IN_BOOK_TRIGGER : "topbar_button";
    const label = saleLive ? "Claim offer" : "Upgrade";
    // The crown alone on a phone, the size of the buttons beside it: the bar
    // has undo, redo, the "⋯" and the account to fit as well.
    if (size === "compact") {
      return (
        <button
          type="button"
          className="icon-button rp-history-button rp-history-button--compact rp-upgrade-icon"
          aria-label={label}
          title={label}
          onClick={() => openProUpgradeDialog(topbarTrigger)}
        >
          <CrownIcon size={ICON_SIZE.md} />
        </button>
      );
    }
    return (
      <button
        type="button"
        className={`btn btn-premium btn-${size}`}
        onClick={() => openProUpgradeDialog(topbarTrigger)}
      >
        <CrownIcon size={ICON_SIZE.md} className="text-[var(--cp-premium-bright)]" />
        <span>{label}</span>
      </button>
    );
  }

  return { signInIntro, renderProUpgradeButton, renderSaveControl, renderProjectCenter, renderMoreMenu, renderPhoneSaveControl };
}
