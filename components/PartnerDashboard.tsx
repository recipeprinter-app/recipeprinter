"use client";

import Link from "next/link";
import { useState } from "react";
import { CookbookStartButton } from "@/components/seo/CookbookStartButton";
import { BookIcon, CheckIcon, CrownIcon, ICON_SIZE } from "@/components/icons";
import { PartnerLinkForm } from "@/components/PartnerLinkForm";
import { PartnerPayouts } from "@/components/PartnerPayouts";
import type { PartnerMe } from "@/lib/partner";

type Partner = Extract<PartnerMe, { partner: true }>;

function untilText(untilMs: number | null): string {
  return untilMs
    ? ` Until ${new Date(untilMs).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.`
    : "";
}

/** What the deal includes, in the words /partner used when it was claimed. */
export function dealRows({ perks, cookbooksUsed }: Partner) {
  const rows: { Icon: typeof CrownIcon; title: string; body: string }[] = [];
  if (perks.pro) {
    rows.push({
      Icon: CrownIcon,
      title:
        perks.pro === "lifetime"
          ? "Pro"
          : `${perks.pro.months} ${perks.pro.months === 1 ? "month" : "months"} of Pro`,
      body: "Every theme, 4×6 cards, printing several recipes at once and no monthly import limit.",
    });
  }
  if (perks.cookbooks === "unlimited") {
    rows.push({
      Icon: BookIcon,
      title: "Free cookbooks",
      body: `Download and print every cookbook you make, as many as you like.${untilText(perks.untilMs)}`,
    });
  } else if (perks.cookbooks) {
    const { count } = perks.cookbooks;
    const used = Math.min(count, cookbooksUsed);
    // Says what they can do, not what's left of it: "1 of 1 left" read like a ration.
    const body =
      used === 0
        ? count === 1
          ? "Download and print a cookbook you make."
          : `Download and print ${count} cookbooks you make.`
        : used === count
          ? count === 1
            ? "You've made yours."
            : `You've made all ${count}.`
          : `${count - used} more to make.`;
    rows.push({
      Icon: BookIcon,
      title: count === 1 ? "A free cookbook" : `${count} free cookbooks`,
      body: `${body}${untilText(perks.untilMs)}`,
    });
  }
  return rows;
}

function dollars(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

const MIN_PAYOUT_CENTS = 2500;

/**
 * What they've earned, where that money is, and getting it to their bank. Only the amounts that
 * exist are listed: a new partner gets one sentence, not a table of zeros.
 */
function Earnings({ referrals, payout }: Pick<Partner, "payout"> & { referrals: NonNullable<Partner["referrals"]> }) {
  const { accounts, readyCents, pendingCents, paidCents } = referrals;
  const rows = [
    {
      label: "Ready to pay",
      note:
        readyCents < 0
          ? "A sale was refunded after we paid you for it. It comes off your next payout."
          : readyCents < MIN_PAYOUT_CENTS
            ? "We'll send it once you have $25 or more."
            : payout?.status === "ready"
              ? "We'll send it on the 3rd."
              : payout?.status === "none"
                ? "Add your bank account and we'll send it."
                : null,
      cents: readyCents,
    },
    { label: "On hold", note: "Each sale waits 30 days in case it's refunded.", cents: pendingCents },
    { label: "Paid to you", note: null, cents: paidCents },
  ].filter(({ cents }) => cents !== 0);
  const people = `${accounts.toLocaleString("en-US")} ${accounts === 1 ? "person has" : "people have"} signed up through you`;
  return (
    <section className="rounded-xl border border-line bg-card">
      <div className="p-cp-4 sm:p-cp-6">
        {rows.length > 0 ? (
          <>
            <h2 className="text-cp-body text-ink-soft">You&apos;ve earned</h2>
            <p className="text-cp-page-title font-extrabold leading-tight tracking-[-0.02em] tabular-nums text-ink">
              {dollars(readyCents + pendingCents + paidCents)}
            </p>
            <p className="mt-1 text-cp-body text-ink-soft">{people}.</p>
            <dl className="mt-cp-5 divide-y divide-line border-t border-line">
              {rows.map(({ label, note, cents }) => (
                <div key={label} className="flex items-baseline justify-between gap-cp-4 py-cp-3 last:pb-0">
                  <dt className="text-cp-body text-ink">
                    {label}
                    {note && <span className="block text-cp-small text-ink-soft">{note}</span>}
                  </dt>
                  <dd className="text-cp-body font-semibold tabular-nums text-ink">{dollars(cents)}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <>
            <h2 className="text-cp-h2 font-extrabold text-ink">
              {accounts > 0 ? `${people}` : "No sign-ups yet"}
            </h2>
            <p className="mt-1 text-cp-body text-ink-soft leading-relaxed">
              {accounts > 0
                ? "When one of them buys something, what you earn shows up here."
                : "Once people sign up through you, you'll see them and what you've earned here."}
            </p>
          </>
        )}
      </div>
      {payout && <PartnerPayouts payout={payout} owed={isOwed(referrals)} />}
    </section>
  );
}

/** Money is waiting for them, ready or still on hold. */
function isOwed({ readyCents, pendingCents }: NonNullable<Partner["referrals"]>): boolean {
  return readyCents + pendingCents > 0;
}

function CopyButton({
  value,
  label,
  ariaLabel,
  className,
}: {
  value: string;
  label: string;
  ariaLabel?: string;
  className: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      aria-label={copied ? undefined : ariaLabel}
      onClick={() => {
        void navigator.clipboard
          .writeText(value)
          .then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          })
          .catch(() => undefined);
      }}
    >
      {copied ? <CheckIcon size={ICON_SIZE.sm} /> : null}
      {copied ? "Copied" : label}
    </button>
  );
}

/** Their link, big enough to read out, with the button they came for. */
function LinkRow({ link, primary }: { link: string; primary: boolean }) {
  return (
    <div className="flex flex-col gap-cp-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="min-w-0 text-cp-emphasis font-extrabold leading-snug tracking-[-0.02em] text-ink [overflow-wrap:anywhere]">
        {link.replace("https://www.", "")}
      </p>
      <CopyButton
        value={link}
        label="Copy link"
        className={`btn ${primary ? "btn-primary" : "btn-secondary"} w-full shrink-0 sm:w-auto`}
      />
    </div>
  );
}

/**
 * A signed-in partner's own page (/partner, from the Partner row in the avatar menu). In the order
 * they come for: copy the link, see what it's earned, get paid. Bank, tax and payout details live
 * on Stripe (PartnerPayouts). Earnings come from CookPilot's commissions
 * (docs/affiliate-program-plan.md).
 */
export function PartnerDashboard({
  partner,
  welcome,
  onLinkSaved,
}: {
  partner: Partner;
  welcome: boolean;
  onLinkSaved: () => Promise<void>;
}) {
  const [changing, setChanging] = useState(false);
  const { referrals, payout, linkOffer, discountCodes, ratePct } = partner;
  const link = partner.referralLink ? `https://www.recipeprinter.com/p/${partner.referralLink.toLowerCase()}` : null;
  // One filled button on the page: giving us somewhere to send their money comes before copying.
  const bankFirst =
    Boolean(referrals && isOwed(referrals)) && (payout?.status === "none" || payout?.status === "incomplete");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-cp-5">
      <header>
        <h1 className="text-cp-page-title font-extrabold leading-[1.1] tracking-[-0.035em]">
          {welcome && link ? "Your link's ready" : "Share and earn"}
        </h1>
        {(link || linkOffer || discountCodes.length > 0) && (
          <p className="mt-cp-3 text-cp-body-lg text-ink-soft leading-relaxed">
            When someone signs up through you, you get{" "}
            {ratePct
              ? `${ratePct}% of what they spend on Pro, Studio and gifts in their first year, after tax.`
              : "a share of what they spend on Pro, Studio and gifts."}
          </p>
        )}
      </header>

      {!link && linkOffer && (
        <section className="rounded-xl border border-line bg-card p-cp-4 sm:p-cp-6">
          <PartnerLinkForm
            label="Choose your link"
            suggested={linkOffer.suggested}
            hint="Pick a name you'll keep. It can't be changed later."
            action="Create link"
            onSaved={onLinkSaved}
          />
        </section>
      )}

      {(link || discountCodes.length > 0) && (
        <section className="rounded-xl border border-line bg-card p-cp-4 sm:p-cp-6">
          <h2 className="sr-only">Your link and codes</h2>
          {link && <LinkRow link={link} primary={!bankFirst} />}
          {discountCodes.map((code, index) => (
            <div
              key={code}
              className={`flex items-center justify-between gap-cp-4 ${link || index > 0 ? "mt-cp-4 border-t border-line pt-cp-4" : ""}`}
            >
              <p className="min-w-0 text-cp-body text-ink-soft">
                Discount code <span className="font-semibold text-ink [overflow-wrap:anywhere]">{code}</span>
              </p>
              <CopyButton
                value={code}
                label="Copy"
                ariaLabel={`Copy code ${code}`}
                className="btn btn-secondary btn-compact shrink-0"
              />
            </div>
          ))}
          {partner.earning === "paused" ? (
            <p className="mt-cp-4 text-cp-small font-bold text-ink">Referrals are paused for now.</p>
          ) : (
            !changing && (
              <p className="mt-cp-4 text-cp-small text-ink-soft leading-relaxed">
                When you post it, say that you earn from it.
                {partner.canChangeLink && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="font-semibold text-brand-ink hover:underline"
                      onClick={() => setChanging(true)}
                    >
                      Change your link
                    </button>
                  </>
                )}
              </p>
            )
          )}
          {link && changing && partner.canChangeLink && (
            <div className="mt-cp-5 border-t border-line pt-cp-5">
              <PartnerLinkForm
                label="New link"
                suggested={null}
                hint="You can change it once. Your first link keeps working too."
                action="Save"
                onSaved={async () => {
                  await onLinkSaved();
                  setChanging(false);
                }}
                onCancel={() => setChanging(false)}
              />
            </div>
          )}
        </section>
      )}

      {referrals && <Earnings referrals={referrals} payout={payout} />}

      <Perks rows={dealRows(partner)} />
      <p className="text-cp-small text-ink-soft">
        <Link href="/partner-terms" className="font-semibold text-brand-ink hover:underline">
          Partner terms
        </Link>
      </p>
    </div>
  );
}

/** What their account has for free. They know already, so it's reference: plain lines, no card. */
function Perks({ rows }: { rows: ReturnType<typeof dealRows> }) {
  if (rows.length === 0) return null;
  return (
    <section className="mt-cp-3">
      <h2 className="text-cp-body font-extrabold text-ink">Free on your account</h2>
      <dl className="mt-cp-2 divide-y divide-line border-y border-line">
        {rows.map(({ title, body }) => (
          <div key={title} className="py-cp-3 sm:flex sm:gap-cp-5">
            <dt className="text-cp-body font-semibold text-ink sm:w-40 sm:shrink-0">{title}</dt>
            <dd className="text-cp-body text-ink-soft leading-relaxed">{body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Included({ rows }: { rows: ReturnType<typeof dealRows> }) {
  if (rows.length === 0) return null;
  return (
    <section className="rounded-xl border border-line bg-card">
      <h2 className="px-cp-4 pt-cp-4 text-cp-body font-extrabold text-ink sm:px-cp-5">What&apos;s included</h2>
      <ul className="mt-cp-2 divide-y divide-line">
        {rows.map(({ Icon, title, body }) => (
          <li key={title} className="flex items-start gap-cp-3 px-cp-4 py-cp-4 sm:px-cp-5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-ink">
              <Icon size={ICON_SIZE.md} />
            </span>
            <div>
              <p className="text-cp-body font-semibold text-ink">{title}</p>
              <p className="mt-0.5 text-cp-small text-ink-soft leading-relaxed">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function NextSteps() {
  return (
    <div className="flex flex-wrap gap-cp-3">
      <CookbookStartButton />
      <Link href="/" className="btn btn-secondary">
        Print recipes
      </Link>
    </div>
  );
}

/**
 * A gift's page (/welcome): what they were given, and nothing about partnering. Gifts are for
 * people offered free use with nothing expected back, so no link, codes or earnings. Joining is in
 * their menu (Share and earn), never here.
 */
export function GiftDashboard({ partner }: { partner: Partner }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-cp-5">
      <div>
        <h1 className="text-cp-page-title font-extrabold leading-[1.1] tracking-[-0.035em]">You&apos;re in</h1>
        <p className="mt-cp-2 text-cp-body text-ink-soft leading-relaxed">Your account&apos;s ready whenever you are.</p>
      </div>
      <Included rows={dealRows(partner)} />
      <NextSteps />
    </div>
  );
}
