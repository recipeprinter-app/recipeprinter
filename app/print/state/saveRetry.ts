"use client";

/**
 * Tries a save again by itself after a failure that may pass (the
 * `BookSession` owner, docs/print-architecture.md): the account couldn't be
 * reached, or a write ran out of time.
 *
 * Only the browser's `online` event used to do this, and an outage on
 * Firestore's side, or a stalled connection, never fires one: "Couldn't save"
 * stayed up until the cook pressed it, however long the account had been back
 * (2026-12-30). Never for a refusal (a conflict, a permission, a book too big):
 * the same write would be refused again.
 */
import { useEffect, useRef } from "react";
import type { AccountSaveStatus } from "@/components/AccountControl";

/** Waits between tries; the last one repeats. Spaced so that a long outage is
    a handful of requests, never a storm of them. */
const RETRY_DELAYS_MS = [10_000, 30_000, 60_000, 120_000];

const FAILED = new Set<AccountSaveStatus | null>(["error", "adoption", "offline"]);

export function useSaveRetry({ saveStatus, mayPass, retry }: {
  saveStatus: AccountSaveStatus | null;
  /** Whether the last failure is one that may pass, read when it is time. */
  mayPass: () => boolean;
  retry: () => Promise<void>;
}) {
  const tries = useRef(0);
  const latest = useRef({ mayPass, retry });
  latest.current = { mayPass, retry };
  useEffect(() => {
    if (saveStatus === "saved" || saveStatus === null) tries.current = 0;
    if (!FAILED.has(saveStatus)) return;
    let timer = 0;
    // Armed again as it goes, not by the status changing: a try that fails at
    // once can leave the status as it was.
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(go, RETRY_DELAYS_MS[Math.min(tries.current, RETRY_DELAYS_MS.length - 1)]);
    };
    const go = () => {
      if (navigator.onLine !== false && latest.current.mayPass()) {
        tries.current += 1;
        void latest.current.retry();
      }
      arm();
    };
    arm();
    // Coming back to the tab is when a cook looks at the status.
    const seen = () => {
      if (document.visibilityState === "visible") go();
    };
    document.addEventListener("visibilitychange", seen);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [saveStatus]);
}
