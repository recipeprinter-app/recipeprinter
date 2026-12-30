"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { claimPendingCodeResume } from "@/lib/emailCodePending";
import { importPackIntentReturnPath } from "@/lib/importPackIntent";
import type { ProBillingCycle } from "@/lib/proProduct";
import { peekProUpgradeIntent, proUpgradeIntentReturnPath } from "@/lib/proUpgradeIntent";
import { purchaseReturnPath } from "@/lib/purchaseAfterSignIn";
import { retryChunkLoad } from "@/lib/retryChunkLoad";
import type { PaidPlan } from "@/lib/upgradeOffer";

const FrontDoorUpgradeDialog = dynamic(
  () => retryChunkLoad(() => import("@/components/FrontDoorUpgradeDialog")).then((mod) => mod.FrontDoorUpgradeDialog),
  { ssr: false },
);

interface Waiting {
  trigger: string;
  spent: boolean;
  /** Back to type an emailed code: open on the sign-in step for this plan. */
  signInFor?: ProBillingCycle;
  signInPlan?: PaidPlan;
}

function samePage(returnTo: string | null, pathname: string): boolean {
  return returnTo !== null && returnTo.split("?")[0] === pathname;
}

/** An upgrade pressed on this page that stopped for sign-in, if one is waiting. */
function waitingUpgrade(pathname: string): Waiting | null {
  // About to be sent back to the page it was pressed on, which resumes it.
  if (purchaseReturnPath()) return null;
  const plan = peekProUpgradeIntent();
  if (plan) {
    // A code was emailed for this plan and the cook went to their mail app,
    // often coming back to a new tab (recording 01a261b4, 2026-12-10).
    if (claimPendingCodeResume()) {
      return { trigger: plan.trigger, spent: false, signInFor: plan.cycle, signInPlan: plan.plan };
    }
    if (samePage(proUpgradeIntentReturnPath(), pathname)) return { trigger: plan.trigger, spent: false };
  }
  return samePage(importPackIntentReturnPath(), pathname) ? { trigger: "import_banner", spent: true } : null;
}

/**
 * Every upgrade carries on once the cook has signed in, on every page
 * (Amelia, 2026-12-28).
 *
 * On a computer the page stays put while they sign in and its open dialog goes
 * straight to checkout. On a phone Google and Apple take the page away, and
 * the one that comes back has no dialog: checkout loads only when it's pressed.
 * /pricing and /print each looked for the waiting upgrade; the homepage, the
 * guides and Projects never did, so signing in there forgot what it was for.
 *
 * So this sits in the root layout, once, and a new upgrade button needs
 * nothing of its own: the shared dialog writes the press down
 * (`onSignInRequired`, lib/importPackIntent), and this loads its checkout on
 * the page it comes back to. It loads nothing when no upgrade is waiting.
 * /print keeps its own (`useProCheckoutAfterSignIn`), because buying there
 * carries on to the print it was stopping.
 */
export function ResumeUpgradeHost() {
  const pathname = usePathname() ?? "/";
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  useEffect(() => {
    setWaiting(pathname === "/print" ? null : waitingUpgrade(pathname));
  }, [pathname]);
  if (!waiting) return null;
  return <FrontDoorUpgradeDialog openSignal={waiting.signInFor ? 1 : 0} {...waiting} />;
}
