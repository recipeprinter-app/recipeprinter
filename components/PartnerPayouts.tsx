"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ExternalIcon, ICON_SIZE, SpinnerIcon } from "@/components/icons";
import { Select } from "@/components/Select";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal";
import { PAYOUT_COUNTRIES, payoutDashboardLink, payoutSetupLink, type PartnerPayout } from "@/lib/partner";

const emailUs = (
  <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="font-semibold text-brand-ink hover:underline">
    Email us
  </a>
);

const COPY: Record<PartnerPayout["status"], { title: string; body: ReactNode; action: string | null }> = {
  none: {
    title: "Where should we send your money?",
    body: "Stripe sends our payouts. Adding your bank account there takes about five minutes, and we never see your bank or tax details.",
    action: "Add bank account",
  },
  incomplete: {
    title: "Stripe still needs a few details",
    body: "Finish there and we can start paying you. What you've earned is safe until then.",
    action: "Finish on Stripe",
  },
  review: {
    title: "Stripe is checking your details",
    body: "It usually takes a few minutes, sometimes a day or two. There's nothing you need to do.",
    action: null,
  },
  ready: {
    title: "Your bank account's connected",
    body: "We pay on the 3rd of each month. Your payouts, bank details and tax forms are on Stripe.",
    action: "Open Stripe",
  },
  unsupported: {
    title: "We'll need to pay you another way",
    body: <>Stripe can&apos;t send money to your account. What you&apos;ve earned is still yours. {emailUs} and we&apos;ll sort it out.</>,
    action: null,
  },
};

const ERRORS: Record<"failed" | "no_email", ReactNode> = {
  failed: "We couldn't open Stripe. Try again in a moment.",
  no_email: <>Your account needs an email address first. {emailUs} and we&apos;ll sort it out.</>,
};

const names = new Intl.DisplayNames(["en"], { type: "region" });
const COUNTRIES = PAYOUT_COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
  a.code === "US" ? -1 : b.code === "US" ? 1 : a.name.localeCompare(b.name),
);

/**
 * Getting paid: the foot of the earnings card on a partner's page. Stripe asks for everything on its own pages; this says where
 * they are and opens the right one. Coming back from Stripe loads the page again, which asks the
 * server afresh, so finishing (or leaving halfway) shows without anything to press.
 */
export function PartnerPayouts({ payout, owed }: { payout: PartnerPayout; /** Money is waiting for them. */ owed: boolean }) {
  const [country, setCountry] = useState(payout.country ?? "US");
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<keyof typeof ERRORS | null>(null);
  const id = useId();
  const { status } = payout;
  const { title, body, action } = COPY[status];
  const settingUp = status === "none" || status === "incomplete";

  // Back from Stripe with the browser's Back button can restore this page as it was left.
  useEffect(() => {
    const reset = () => setOpening(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function open() {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      const result = await (settingUp ? payoutSetupLink(country) : payoutDashboardLink());
      if (result.ok) {
        window.location.assign(result.url);
        return;
      }
      setError(result.reason === "no_email" ? "no_email" : "failed");
    } catch {
      setError("failed");
    }
    setOpening(false);
  }

  // Nobody hands over bank details for nothing: until there's money, this only says how it works.
  if (status === "none" && !owed) {
    return (
      <p className="border-t border-line px-cp-4 py-cp-4 text-cp-body text-ink-soft leading-relaxed sm:px-cp-6">
        We pay on the 3rd of each month. Once you&apos;ve earned something, you&apos;ll add your bank account here.
      </p>
    );
  }

  return (
    <div className="border-t border-line p-cp-4 sm:p-cp-6">
      <h3 className="text-cp-body font-extrabold text-ink">{title}</h3>
      <p className="mt-1 text-cp-body text-ink-soft leading-relaxed">{body}</p>
      {action && (
        <div className="mt-cp-4 flex flex-col gap-cp-3 sm:items-start">
          {settingUp && (
            <div className="sm:w-60">
              <label htmlFor={id} className="field-label">
                Country
              </label>
              <Select id={id} className="field" value={country} onChange={(event) => setCountry(event.target.value)}>
                {COUNTRIES.map(({ code, name }) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <button
            type="button"
            className={`btn ${settingUp && owed ? "btn-primary" : "btn-secondary"} w-full sm:w-auto`}
            aria-busy={opening}
            disabled={opening}
            onClick={() => void open()}
          >
            {action}
            {opening ? <SpinnerIcon size={ICON_SIZE.sm} /> : <ExternalIcon size={ICON_SIZE.sm} />}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="field-error mt-cp-2">
          {ERRORS[error]}
        </p>
      )}
      {settingUp && (
        <p className="mt-cp-3 text-cp-small text-ink-soft">
          Country not listed? {emailUs} and we&apos;ll work out another way to pay you.
        </p>
      )}
    </div>
  );
}
