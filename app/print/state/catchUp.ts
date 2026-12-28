"use client";

/**
 * Catching up with the account when the cook comes back to an open book (the
 * `BookSession` owner, docs/print-architecture.md).
 *
 * A page used to learn that another device had saved only when its own next
 * save was refused, so a phone went on showing the old book, took edits on top
 * of it, and then said "Newer version found" (production 2026-12-24). Now it
 * asks when the tab is shown again, the connection returns, or the page finds
 * its saved document on arriving, and shows the newer version (with this
 * device's unsaved changes combined in) before anything is edited.
 *
 * Like the combine (autoCombine.ts), only at a moment that takes nothing out
 * of the cook's hands.
 */
import { useEffect, useRef } from "react";
import { AFTER_EDIT_MS, nothingInHand, onSettling } from "@/lib/quietMoment";

/** A check that got no answer (a phone's connection is often still waking) is
    tried this many times, this far apart, then left to the next return. */
const TRIES = 3;
const RETRY_MS = 5_000;

/** `later`: no answer, or something came up meanwhile. */
export type CatchUpResult = "done" | "later";

export function useCatchUp({ book, blocked, catchUp }: {
  /** The saved document on screen and whose it is, or null while there is none to check. */
  book: string | null;
  /** Something the book can't be replaced under: an Undo toast, a print, a conflict. */
  blocked: boolean;
  catchUp: () => Promise<CatchUpResult>;
}) {
  const latest = useRef({ blocked, catchUp });
  latest.current = { blocked, catchUp };
  const attemptRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!book) return;
    let stopped = false;
    let running = false;
    let triesLeft = 0;
    let timer: number | undefined;
    const attempt = () => {
      if (stopped || running || triesLeft <= 0 || document.visibilityState === "hidden") return;
      // Not now: leaving the field, the work finishing, or `blocked` clearing tries again.
      if (latest.current.blocked || !nothingInHand()) return;
      window.clearTimeout(timer);
      const left = triesLeft - 1;
      triesLeft = 0;
      running = true;
      void latest.current.catchUp().then((result) => {
        running = false;
        // A return during the check asked for a fresh one, which outranks this.
        if (result === "later") triesLeft = Math.max(triesLeft, left);
        if (!stopped && triesLeft > 0) timer = window.setTimeout(attempt, result === "later" ? RETRY_MS : 0);
      });
    };
    attemptRef.current = attempt;
    const returned = () => {
      if (document.visibilityState === "hidden") return;
      triesLeft = TRIES;
      attempt();
    };
    // On arrival, once the autosave has taken its baseline from the book.
    timer = window.setTimeout(returned, AFTER_EDIT_MS);
    document.addEventListener("visibilitychange", returned);
    window.addEventListener("pageshow", returned);
    window.addEventListener("online", returned);
    const stopSettling = onSettling(attempt);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", returned);
      window.removeEventListener("pageshow", returned);
      window.removeEventListener("online", returned);
      stopSettling();
    };
  }, [book]);

  useEffect(() => {
    if (!blocked) attemptRef.current();
  }, [blocked]);
}
