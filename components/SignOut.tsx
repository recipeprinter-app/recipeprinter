"use client";

import { useState } from "react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { loadOnDemand } from "@/lib/loadOnDemand";
import { signOutOnPurpose } from "@/lib/sessionEnd";

// Out of every page's first load, and here before it is asked for: the question
// comes up mostly when the connection has gone, too late to download it.
const ConfirmDialog = loadOnDemand(() => import("@/components/ConfirmDialog").then((m) => m.ConfirmDialog));

/**
 * What every Sign out button does: saves what isn't saved, then signs out, and
 * asks first when something couldn't be. Render `dialog` somewhere that
 * outlives the button (a menu closes when it is pressed).
 */
export function useSignOut({ leaving, done }: { leaving?: () => void; /** Signed out, or asking. */ done?: () => void } = {}) {
  const [state, setState] = useState<"idle" | "busy" | "unsaved" | "failed">("idle");
  const [asking, setAsking] = useState<"unsaved" | "failed">("unsaved");

  async function signOutNow(anyway: boolean) {
    setState("busy");
    const outcome = await signOutOnPurpose(getFirebaseAuth(), { anyway, leaving }).catch(() => "failed" as const);
    if (outcome === "signed_out") setState("idle");
    else {
      setAsking(outcome);
      setState(outcome);
    }
    done?.();
  }

  const unsaved = asking === "unsaved";
  return {
    busy: state === "busy",
    signOut: () => void (state === "busy" ? undefined : signOutNow(false)),
    dialog: (
      <ConfirmDialog
        open={state === "unsaved" || state === "failed"}
        title={unsaved ? "Some changes aren’t saved yet" : "We couldn’t sign you out"}
        description={
          unsaved
            ? "We couldn’t get your latest changes to your account. If you sign out now, they stay in this browser, and only you can open them when you sign in here again."
            : "You’re still signed in. Try again."
        }
        tone="primary"
        cancelLabel="Stay signed in"
        confirmLabel={unsaved ? "Sign out anyway" : "Try again"}
        onCancel={() => setState("idle")}
        onConfirm={() => void signOutNow(unsaved)}
      />
    ),
  };
}
