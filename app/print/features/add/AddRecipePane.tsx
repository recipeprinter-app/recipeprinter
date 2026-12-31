"use client";

/**
 * The Add dialog (the `add` feature, docs/print-architecture.md), with
 * "Your recipes" in it for a signed-in cook. Moved out of the print page's JSX unchanged (A-3); reads the stores it needs (app/print/state/stores.tsx) and runs no effects.
 */
import { ImportsUncountedHere } from "@/components/ImportUsageBadge";
import { heldAmong } from "@/lib/heldImports";
import { isRecipeEntry } from "@/lib/bookPages";
import { Access } from "@/lib/access/plans";
import { track } from "@/lib/analytics";
import { CHANGE_RECIPE_TRIGGER } from "@/lib/addMoreTrigger";
import { printedOneAtATimeShown } from "@/lib/proUpgradeCopy";
import { printedOneAtATime } from "@/lib/soloPrintCount";
import { SeveralRecipesLine } from "@/components/print/SeveralRecipesLine";
import { endPaprikaLead, notePaprikaLeadImport, usePaprikaLeads } from "@/lib/paprikaLead";
import { SavedRecipesContext } from "@/components/import/savedRecipesContext";
import { QueueItem, Section } from "@/types/recipe";
import { useAddDialogStore, useAddTargetStore, useProjectMetaStore, useQueueStore } from "@/app/print/state/stores";
import { loadOnDemand } from "@/lib/loadOnDemand";

// Opened by a press, so it isn't in the page's first load.
const AddRecipeDialog = loadOnDemand(() => import(/* webpackChunkName: "print-on-demand" */ "@/components/AddRecipeDialog").then((m) => m.AddRecipeDialog));

export interface AddRecipePaneProps {
  savedRecipesSource: { uid: string | null; currentProjectId: string; onAdd: (copies: QueueItem[]) => Promise<number>; } | null;
  armSwap: () => void;
  multiRecipeAddLocked: boolean;
  singleRecipeOnly: boolean;
  openProUpgradeDialog: (trigger: string) => void;
  addChapterTarget: { options: { id: string; label: string; }[]; value: string | null; onChange: (sectionId: string) => void; onNewChapter?: () => void; } | undefined;
  sections: Section[];
  access: Access;
}

export function AddRecipePane({ savedRecipesSource, armSwap, multiRecipeAddLocked, singleRecipeOnly, openProUpgradeDialog, addChapterTarget, sections, access }: AddRecipePaneProps) {
  // Read from the print page's stores (app/print/state/stores.tsx).
  const { swapRef, cancelSwap } = useAddTargetStore();
  // Read from the print page's stores (app/print/state/stores.tsx).
  const { showAddRecipeDialog, setShowAddRecipeDialog, setAddDialogFrom, setSwapDialogOpen, swapDialogOpen, addDialogFrom, addDialogWelcome, setAddDialogWelcome } = useAddDialogStore();
  const paprikaLeads = usePaprikaLeads();
  // Read from the print page's stores (app/print/state/stores.tsx).
  const queue = useQueueStore();
  const projectMeta = useProjectMetaStore();
  // How many they've printed on their own today, when Pro would print the rest
  // together; 0 anywhere else, and for the first couple of prints.
  const printedAlone =
    showAddRecipeDialog && swapDialogOpen && multiRecipeAddLocked
      ? printedOneAtATimeShown({ printedOneAtATime: printedOneAtATime() })
      : 0;
  return (
    <ImportsUncountedHere.Provider value={access.can({ kind: "unlimited_imports" })}>
      {/* "Your recipes" in the Add dialog: signed in only (it reads the
          account's projects), and not for "Change recipe", which takes one. */}
      <SavedRecipesContext.Provider value={savedRecipesSource}>
      <AddRecipeDialog
        open={showAddRecipeDialog}
        onClose={(added) => {
          if (addDialogWelcome) {
            // Opened from the welcome, answered the way the Add dialog always
            // is: something added, or closed.
            const recipeCount = queue.items.filter(isRecipeEntry).length;
            if (added) track("cookbook_onboarding_started", { hasRecipes: recipeCount > 0, recipeStep: "import", choice: "imported", recipeCount });
            else track("cookbook_onboarding_dismissed", { via: "close", recipeStep: "import", recipeCount });
            setAddDialogWelcome(false);
          }
          setShowAddRecipeDialog(false);
          setAddDialogFrom("new");
          setSwapDialogOpen(false);
          // Closed without adding anything: the swap never happened.
          if (swapRef.current && !swapRef.current.baseline) cancelSwap();
        }}
        title={swapDialogOpen ? "Print a different recipe" : undefined}
        primarySource={paprikaLeads ? "paprika" : undefined}
        replacing={swapDialogOpen}
        footnote={
          printedAlone > 0 && (
            <SeveralRecipesLine
              printed={printedAlone}
              onOpen={() => {
                track("pro_feature_encountered", { feature: "batch_print", source: CHANGE_RECIPE_TRIGGER });
                // On top of this dialog, so closing it comes straight back.
                openProUpgradeDialog(CHANGE_RECIPE_TRIGGER);
              }}
            />
          )
        }
        items={queue.items}
        onAddUrl={(url) => {
          armSwap();
          queue.addUrl(url);
          endPaprikaLead();
        }}
        onAddImageFiles={(files, label) => {
          armSwap();
          queue.addImageFiles(files, label);
          endPaprikaLead();
        }}
        onAddText={(text) => {
          armSwap();
          queue.addText(text);
          endPaprikaLead();
        }}
        onAddReadyRecipes={async (recipes) => {
          armSwap();
          const replacesId = swapRef.current?.oldId;
          const landed = await queue.addReadyRecipes(recipes, replacesId ? { replacesId } : undefined);
          if (landed > 0) notePaprikaLeadImport(recipes[0]!.method);
          // Held for the upgrade isn't turned away: the picker is done with them.
          return landed + heldAmong(recipes);
        }}
        lastSource={projectMeta.meta.lastImportSource ?? "url"}
        onSourceUsed={projectMeta.setLastImportSource}
        libraryLocked={multiRecipeAddLocked && !swapDialogOpen}
        librarySingleSelect={swapDialogOpen || (singleRecipeOnly && !multiRecipeAddLocked)}
        onLibraryLockedTap={() => {
          track("pro_feature_encountered", { feature: "batch_print", source: "add_more_recipes" });
          openProUpgradeDialog("add_more_recipes");
        }}
        chapterTarget={addChapterTarget}
        from={addDialogFrom}
        bookRecipes={
          addChapterTarget
            ? {
                // Finished recipes only: one still importing has nothing to
                // show yet and lands where it was aimed anyway.
                recipes: sections.flatMap((section) =>
                  section.items
                    .filter((item) => item.status === "ready")
                    .map((item) => ({ item, chapterTitle: section.title?.trim() ?? "", sectionId: section.id })),
                ),
                // The same commit a rail drag makes, so it gets the same undo.
                onMove: (itemIds, sectionId) => {
                  const destination = projectMeta.meta.sections.find((section) => section.id === sectionId);
                  if (!destination) return;
                  projectMeta.moveItems(itemIds, sectionId, destination.itemIds.length);
                },
              }
            : undefined
        }
      />
      </SavedRecipesContext.Provider>
    </ImportsUncountedHere.Provider>
  );
}
