"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
import { PlanColumns } from "@/components/PlanColumns";
import { OpeningStatus } from "@/components/OpeningStatus";
import { track } from "@/lib/analytics";
import { proCycleToOpenOn } from "@/lib/blackFriday";
import { readCookPilotWasSignedIn } from "@/lib/cookPilotSession";
import type { ProBillingCycle } from "@/lib/proProduct";
import { retryChunkLoad } from "@/lib/retryChunkLoad";
import type { PaidPlan } from "@/lib/upgradeOffer";

type Request = { plan: PaidPlan; cycle: ProBillingCycle; n: number };
type Checkout = ComponentType<{ request: Request | null }>;

const loadCheckout = () =>
  retryChunkLoad(() => import("@/components/seo/PricingProCheckout")).then((mod) => mod.default as Checkout);

/**
 * /pricing's plans (Amelia, 2026-12-10): Free, Pro and
 * Studio under one Yearly / Monthly switch, each paid plan with its own
 * Get button that opens the upgrade dialog on that plan and period. The
 * checkout behind it (sign-in, App Check) loads on the first press, or on
 * arrival for someone signed in. An upgrade that stopped for sign-in is
 * carried on by `ResumeUpgradeHost`, as on every page.
 */
export function PricingPlans() {
  const [cycle, setCycle] = useState<ProBillingCycle>(proCycleToOpenOn);
  const [request, setRequest] = useState<Request | null>(null);
  const [Checkout, setCheckout] = useState<Checkout | null>(null);

  const [failed, setFailed] = useState(false);
  // Loading on arrival is quiet: only a press is owed an answer.
  const [pressed, setPressed] = useState(false);

  function load() {
    setFailed(false);
    loadCheckout()
      .then((component) => setCheckout(() => component))
      .catch(() => {
        setRequest(null);
        setFailed(true);
      });
  }

  useEffect(() => {
    if (readCookPilotWasSignedIn()) load();
  }, []);

  return (
    <div className="flex flex-col gap-cp-4">
      <PlanColumns
        cycle={cycle}
        onCycle={(next) => {
          setCycle(next);
          track("pro_plan_selected", { cycle: next, plan: "both" });
        }}
        onChoose={(plan, chosen) => {
          track("pro_continue_clicked", { cycle: chosen, plan, surface: "pricing_page", trigger: "pricing_page" });
          setPressed(true);
          setRequest((last) => ({ plan, cycle: chosen, n: (last?.n ?? 0) + 1 }));
          if (!Checkout) load();
        }}
        freeNote="No account needed to print"
        freeAction={
          <Link href="/" className="btn btn-secondary w-full">
            Start printing
          </Link>
        }
      />
      {request && !Checkout && <OpeningStatus />}
      {failed && pressed && (
        <p className="text-center text-cp-small text-ink-soft" role="alert">
          We couldn&apos;t open that. Check your connection and try again.
        </p>
      )}
      {Checkout && <Checkout request={request} />}
    </div>
  );
}
