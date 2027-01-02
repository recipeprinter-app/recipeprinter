"use client";

import { useSyncExternalStore } from "react";
import { sessionStore } from "@/lib/storage";
import type { PrintCardSize } from "@/types/recipe";

/**
 * What a landing page's button opens. Every page says so for each button it
 * has (`opensAs` in lib/seoLandingPages.ts), and the button and what /print
 * opens with both come from it, so a page can't promise one thing and open
 * another (docs/product-principles.md, 3).
 */
export type OpensAs =
  /** One full-page recipe. */
  | "page"
  /** 4×6 recipe cards. */
  | "card"
  /** One recipe, with PDF on the main button. */
  | "pdf"
  | "cookbook"
  /** A cookbook, called a binder. */
  | "binder"
  | "gift"
  /** Full pages, chosen by name on My recipes: opens at that size whatever
      this browser printed last. */
  | "pages";

/**
 * How the job in this tab was arrived at.
 *
 * `held` is what the page set for them: 4×6 for "card", PDF on the main button
 * for "pdf". It belongs to this job in this tab and is never written to the
 * browser's own print settings, or the next ordinary recipe would open as a
 * card and ask for Pro. The cook's first choice of their own ends it.
 */
interface Arrival {
  opensAs: OpensAs;
  projectId: string;
  held: boolean;
}

const KEY = "recipeprinter:arrival:v1";

/** For a browser that blocks site data: at least this page remembers. */
let current: Arrival | null | undefined;
const listeners = new Set<() => void>();

function read(): Arrival | null {
  if (current === undefined) current = sessionStore.getJson<Arrival>(KEY);
  return current;
}

function write(next: Arrival | null) {
  current = next;
  if (next) sessionStore.setJson(KEY, next);
  else sessionStore.remove(KEY);
  for (const listener of listeners) listener();
}

/** A new job began: from a landing page's button, or (null) any other way. */
export function arriveAs(opensAs: OpensAs | null | undefined, projectId: string | undefined) {
  if (opensAs && projectId) write({ opensAs, projectId, held: true });
  else if (read()) write(null);
}

/** The cook chose for themselves, so their choice is the one kept. */
export function releaseArrival() {
  const arrival = read();
  if (arrival?.held) write({ ...arrival, held: false });
}

const holds = (opensAs: OpensAs, projectId: string | undefined) => {
  const arrival = read();
  return Boolean(arrival?.held && arrival.opensAs === opensAs && arrival.projectId === projectId);
};

/** The size this job arrived at, or null when the browser's own size stands. */
export function heldCardSize(projectId: string | undefined): PrintCardSize | null {
  if (holds("card", projectId)) return "card-6x4";
  return holds("pages", projectId) ? "letter" : null;
}

export function arrivedForPdf(projectId: string | undefined): boolean {
  return holds("pdf", projectId);
}

/** This book was begun as a binder, in this tab. Not `held`: nothing the cook
    chooses makes it stop being one. */
export function binderArrival(projectId: string | undefined): boolean {
  const arrival = read();
  return Boolean(projectId && arrival?.opensAs === "binder" && arrival.projectId === projectId);
}

export function onArrivalChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useArrivedForPdf(projectId: string | undefined): boolean {
  return useSyncExternalStore(
    onArrivalChange,
    () => arrivedForPdf(projectId),
    () => false,
  );
}

/** For events: what the page they came from promised. */
export function arrivalProps(): { opensAs?: OpensAs } {
  const arrival = read();
  return arrival ? { opensAs: arrival.opensAs } : {};
}
