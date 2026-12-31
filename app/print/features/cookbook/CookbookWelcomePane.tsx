"use client";

/**
 * The new cookbook's welcome (the `cookbook` feature, docs/print-architecture.md):
 * the dialog and what it reports. "Start adding recipes" opens the Add dialog
 * (features/add/AddRecipePane). Someone on Studio goes straight there: the
 * welcome is about what Studio adds, and they have it (Amelia, 2026-12-28).
 * Reads the stores it needs (app/print/state/stores.tsx). Its effects decide
 * which of the two a new book opens on, and count the book's recipes for
 * `cookbook_recipes_reached`.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CookbookWelcomeDialog, type StudioWelcome } from "@/components/CookbookWelcomeDialog";
import { useBookKindWords } from "@/lib/bookKind";
import { isRecipeEntry } from "@/lib/bookPages";
import { downloadsEveryBook, type Ownership } from "@/lib/access/plans";
import { track } from "@/lib/analytics";
import { readCookPilotWasSignedIn } from "@/lib/cookPilotSession";
import type { CustomerInfoLoadStatus } from "@/lib/proAccessFallback";
import { useCookbookMilestones } from "./useCookbookMilestones";
import { useAddDialogStore, usePageDialogsStore, useQueueStore } from "@/app/print/state/stores";

/** How long a new book waits for a signed-in cook's plan before it shows the
    welcome anyway. */
const PLAN_WAIT_MS = 2000;

export interface CookbookWelcomePaneProps {
  owned: Ownership;
  authReady: boolean;
  /** The signed-in account, if there is one. */
  uid: string | null;
  customerInfoStatus: CustomerInfoLoadStatus;
  /** The account whose profile (and saved copy of its plan) has been read. */
  profileSettledUid: string | null;
  cookbookPrice: string;
  partner: boolean;
  studio?: StudioWelcome;
  cookbookMode: boolean;
  cookbookProjectId: string | null;
}

/** Whether "not on Studio" is still a guess: the account, or its plan, hasn't been read. */
function planUnread({ authReady, uid, customerInfoStatus, profileSettledUid }: Pick<CookbookWelcomePaneProps, "authReady" | "uid" | "customerInfoStatus" | "profileSettledUid">): boolean {
  if (!authReady) return readCookPilotWasSignedIn();
  if (uid === null) return false;
  return customerInfoStatus === "idle" || (customerInfoStatus === "error" && profileSettledUid !== uid);
}

export function CookbookWelcomePane({ owned, authReady, uid, customerInfoStatus, profileSettledUid, cookbookPrice, partner, studio, cookbookMode, cookbookProjectId }: CookbookWelcomePaneProps): ReactNode {
  // Read from the print page's stores (app/print/state/stores.tsx).
  const { showCookbookOfferDialog, setShowCookbookOfferDialog } = usePageDialogsStore();
  const { setShowAddRecipeDialog, setAddDialogFrom, setSwapDialogOpen, setAddDialogWelcome } = useAddDialogStore();
  const queue = useQueueStore();
  const { kind: bookKind } = useBookKindWords();
  // The book whose welcome opened the Add dialog in this visit, for the milestones.
  const reachedAddFor = useRef<string | null | undefined>(undefined);
  useCookbookMilestones({
    cookbookMode,
    cookbookId: cookbookProjectId,
    items: queue.items,
    bookKind,
    recipeStep: () => (reachedAddFor.current === cookbookProjectId ? "import" : undefined),
  });

  const openAdd = () => {
    reachedAddFor.current = cookbookProjectId;
    setShowCookbookOfferDialog(false);
    // The Add dialog as it opens from the rail's Add.
    setAddDialogFrom("new");
    setSwapDialogOpen(false);
    setAddDialogWelcome(true);
    setShowAddRecipeDialog(true);
  };

  // A new book asks for its welcome (useCookbookBuild). Someone on Studio gets
  // the Add dialog in its place, or just the book when a recipe is already on
  // its way in. Once the welcome is up it stays, whatever is learned after.
  const [welcomeUp, setWelcomeUp] = useState(false);
  const [waitedLongEnough, setWaitedLongEnough] = useState(false);
  const onStudio = downloadsEveryBook(owned);
  const unread = planUnread({ authReady, uid, customerInfoStatus, profileSettledUid });
  useEffect(() => {
    if (!showCookbookOfferDialog) {
      setWelcomeUp(false);
      setWaitedLongEnough(false);
      return;
    }
    if (welcomeUp) return;
    if (onStudio) {
      if (queue.items.some(isRecipeEntry)) setShowCookbookOfferDialog(false);
      else openAdd();
      return;
    }
    if (unread && !waitedLongEnough) {
      const timer = window.setTimeout(() => setWaitedLongEnough(true), PLAN_WAIT_MS);
      return () => window.clearTimeout(timer);
    }
    setWelcomeUp(true);
    track("cookbook_welcome_shown", {
      version: "one_screen",
      bookKind,
      price: cookbookPrice,
      // One still importing isn't in the book yet.
      recipeCount: queue.items.filter((item) => isRecipeEntry(item) && item.status === "ready").length,
    });
    // Decided from what the book holds at that moment, not again as it fills.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCookbookOfferDialog, welcomeUp, onStudio, unread, waitedLongEnough]);

  const dismiss = (via: "close" | "look_around") => {
    // Only the panel goes: the cook just watched this book get built, and
    // closing what sits on top of it is not a decision to throw it away.
    track("cookbook_onboarding_dismissed", {
      price: cookbookPrice,
      via,
      bookKind,
      recipeCount: queue.items.filter(isRecipeEntry).length,
    });
    setShowCookbookOfferDialog(false);
  };

  return (
    <CookbookWelcomeDialog
      open={showCookbookOfferDialog && welcomeUp}
      partner={partner}
      studio={studio}
      onAddRecipes={() => {
        track("cookbook_welcome_add_pressed", { bookKind });
        openAdd();
      }}
      onLookAround={() => dismiss("look_around")}
      onClose={() => dismiss("close")}
    />
  );
}
