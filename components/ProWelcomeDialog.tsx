"use client";

import { useRouter } from "next/navigation";
import { whenCollecting } from "@/lib/collectRecipesLive";
import { navigateAfterOverlayHistory } from "@/lib/useBackDismiss";
import { Dialog } from "@/components/Dialog";
import { emailNeedsConfirming } from "@/lib/accountPassword";
import { currentFirebaseAuth } from "@/lib/firebase/client";
import { UpgradeQuestion } from "@/components/UpgradeQuestion";
import { CrownIcon, ICON_SIZE, XIcon } from "@/components/icons";

const WELCOME = {
  pro: {
    title: "Welcome to Pro!",
    body: "Enjoy unlimited imports, every theme and card size, and printing multiple recipes at once.",
  },
  studio: {
    title: "Welcome to Studio!",
    body: whenCollecting(
      "Enjoy everything in Pro, plus cookbooks you can design and download, and one link to collect recipes from everyone.",
      "Enjoy everything in Pro, plus cookbooks you can design, download and print.",
    ),
  },
} as const;

/**
 * "Welcome to Pro!" or "Welcome to Studio!": shown once, right after a purchase,
 * or after redeeming a gift, when it sends them home to start (Amelia,
 * 2026-12-02). It names the plan bought (Amelia, 2026-12-11). A buyer is asked
 * what almost stopped them (Amelia, 2026-12-30); a gift's redeemer didn't
 * decide to upgrade, so they aren't.
 */
export function ProWelcomeDialog({
  onClose,
  gift = false,
  plan = "pro",
}: {
  onClose: () => void;
  gift?: boolean;
  plan?: "pro" | "studio";
}) {
  const words = WELCOME[plan];
  const router = useRouter();
  // An address that has never been confirmed. What they just paid for lives
  // under it, so a typo is worth catching now. Auth has started already: nobody
  // buys or redeems signed out.
  const user = currentFirebaseAuth()?.currentUser;
  const unconfirmedEmail = user && emailNeedsConfirming(user) ? user.email : null;
  return (
    <Dialog
      onClose={onClose}
      labelledBy="pro-welcome-title"
      portal
      className="no-print sheet-scrim"
      panelClassName="sheet sheet--sm"
    >
      <button type="button" className="icon-close-btn absolute right-3 top-3" aria-label="Close" onClick={onClose}>
        <XIcon size={ICON_SIZE.md} />
      </button>
      <div className="flex items-center gap-2 pr-8">
        <CrownIcon size={ICON_SIZE.md} className="text-[var(--cp-premium-bright)]" />
        <h2 id="pro-welcome-title" className="text-cp-dialog-title font-extrabold tracking-tight">
          {words.title}
        </h2>
      </div>
      <p className="text-cp-body text-ink-soft">
        {words.body}
      </p>
      {unconfirmedEmail && (
        <p className="text-cp-small text-ink-soft">
          It&rsquo;s saved to <span className="break-all">{unconfirmedEmail}</span>. When you have a minute, confirm that
          email in Settings so you can always get back in.
        </p>
      )}
      {gift ? (
        // Home on the far side of the dialog's own history pop, which would
        // otherwise cancel it (see `navigateAfterOverlayHistory`).
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={() => {
            onClose();
            navigateAfterOverlayHistory(() => router.push("/"));
          }}
        >
          Start adding recipes
        </button>
      ) : (
        <UpgradeQuestion plan={plan} onDone={onClose} />
      )}
    </Dialog>
  );
}
