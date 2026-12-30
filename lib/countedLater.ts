import { retryChunkLoad } from "@/lib/retryChunkLoad";

/**
 * Code that only counts or reports what a cook did, fetched when there is
 * something to tell it. Nothing on screen waits for it, and /print's first
 * load has no room (scripts/bundle-budget.mjs). Calls land in the order made.
 * One whose code can't be fetched goes uncounted;
 * a bug in that code still reaches error tracking.
 */
function later<Module>(load: () => Promise<Module>) {
  let loading: Promise<Module> | undefined;
  return (tell: (code: Module) => void) => void (loading ??= retryChunkLoad(load)).then(tell, () => (loading = undefined));
}

/** Cooks back at work they left on an earlier day. */
export const savedWorkReturn = later(() => import("@/lib/savedWorkReturn"));
/** Imports the cook then rewrote: the sign one was read wrong. */
export const importCorrections = later(() => import("@/lib/importCorrections"));
