"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ICON_SIZE, SpinnerIcon } from "@/components/icons";
import { track } from "@/lib/analytics";
import { turnOffCollectionEmails } from "@/lib/collections";

/**
 * Turns one cookbook's "recipes are waiting" emails off, with no sign-in. It
 * takes a press, since mail programs open links to check them. The token is
 * after the #, where no server sees it (lib/collectionPrivacy.ts keeps it out
 * of analytics too).
 */
export function EmailsOff() {
  const [state, setState] = useState<"ask" | "busy" | "failed" | "off" | "gone">("ask");
  const done = useRef<HTMLHeadingElement>(null);

  async function turnOff() {
    setState("busy");
    const ok = await turnOffCollectionEmails(window.location.hash.slice(1)).catch(() => null);
    if (ok) track("collection_emails_changed", { on: false, from: "email" });
    setState(ok === null ? "failed" : ok ? "off" : "gone");
    // The button they pressed is gone, so the keyboard goes to what replaced it.
    if (ok !== null) requestAnimationFrame(() => done.current?.focus());
  }

  const heading = "text-cp-h2-lg font-extrabold leading-[1.08] tracking-[-0.04em]";
  const line = "mt-cp-3 text-cp-body-lg leading-relaxed text-ink-soft";
  if (state === "off" || state === "gone") {
    return (
      <>
        <h1 ref={done} tabIndex={-1} className={`${heading} outline-none`}>
          {state === "off" ? "Emails are off" : "There are no emails to turn off"}
        </h1>
        <p className={line}>
          {state === "off"
            ? "We won't email you about new recipes for this cookbook. They'll still be waiting when you open it, and you can turn emails back on in your recipe collection."
            : "This cookbook isn't collecting recipes anymore."}
        </p>
        <Link href="/projects" className="btn btn-secondary mt-cp-5">
          Go to my projects
        </Link>
      </>
    );
  }
  return (
    <>
      <h1 className={heading}>Turn off emails for this cookbook?</h1>
      <p className={line}>People can still send you recipes. We just won&apos;t email you when they do.</p>
      {state === "failed" ? (
        <p role="alert" className="field-error mt-cp-4">
          Emails are still on. Check your connection and try again.
        </p>
      ) : null}
      <button type="button" className="btn btn-primary mt-cp-5" disabled={state === "busy"} onClick={() => void turnOff()}>
        {state === "busy" ? <SpinnerIcon size={ICON_SIZE.md} /> : null}
        Turn off emails
      </button>
    </>
  );
}
