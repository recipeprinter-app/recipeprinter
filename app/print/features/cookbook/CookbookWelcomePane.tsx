"use client";

/**
 * The new cookbook's welcome (the `cookbook` feature, docs/print-architecture.md):
 * the dialog and what it reports. "Start adding recipes" opens the Add dialog
 * (features/add/AddRecipePane).
 * Reads the stores it needs (app/print/state/stores.tsx). Its one effect
 * counts the book's recipes for `cookbook_recipes_reached`.
 */
import { useRef, type ReactNode } from "react";
import { CookbookWelcomeDialog, type StudioWelcome } from "@/components/CookbookWelcomeDialog";
import { isRecipeEntry } from "@/lib/bookPages";
import { track } from "@/lib/analytics";
import { useCookbookMilestones } from "./useCookbookMilestones";
import { useAddDialogStore, usePageDialogsStore, useQueueStore } from "@/app/print/state/stores";

export interface CookbookWelcomePaneProps {
  cookbookPrice: string;
  partner: boolean;
  studio?: StudioWelcome;
  cookbookMode: boolean;
  cookbookProjectId: string | null;
}

export function CookbookWelcomePane({ cookbookPrice, partner, studio, cookbookMode, cookbookProjectId }: CookbookWelcomePaneProps): ReactNode {
  // Read from the print page's stores (app/print/state/stores.tsx).
  const { showCookbookOfferDialog, setShowCookbookOfferDialog } = usePageDialogsStore();
  const { setShowAddRecipeDialog, setAddDialogFrom, setSwapDialogOpen, setAddDialogWelcome } = useAddDialogStore();
  const queue = useQueueStore();
  // The book whose welcome opened the Add dialog in this visit, for the milestones.
  const reachedAddFor = useRef<string | null | undefined>(undefined);
  useCookbookMilestones({
    cookbookMode,
    cookbookId: cookbookProjectId,
    items: queue.items,
    recipeStep: () => (reachedAddFor.current === cookbookProjectId ? "import" : undefined),
  });

  const dismiss = (via: "close" | "look_around") => {
    // Only the panel goes: the cook just watched this book get built, and
    // closing what sits on top of it is not a decision to throw it away.
    track("cookbook_onboarding_dismissed", {
      price: cookbookPrice,
      via,
      recipeCount: queue.items.filter(isRecipeEntry).length,
    });
    setShowCookbookOfferDialog(false);
  };

  return (
    <CookbookWelcomeDialog
      open={showCookbookOfferDialog}
      partner={partner}
      studio={studio}
      onAddRecipes={() => {
        track("cookbook_welcome_add_pressed", {});
        reachedAddFor.current = cookbookProjectId;
        setShowCookbookOfferDialog(false);
        // The Add dialog as it opens from the rail's Add.
        setAddDialogFrom("new");
        setSwapDialogOpen(false);
        setAddDialogWelcome(true);
        setShowAddRecipeDialog(true);
      }}
      onLookAround={() => dismiss("look_around")}
      onClose={() => dismiss("close")}
    />
  );
}
