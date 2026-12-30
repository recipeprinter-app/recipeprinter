"use client";

import { useEffect, useState, type ComponentType } from "react";
import { OpeningStatus } from "@/components/OpeningStatus";
import { retryChunkLoad } from "@/lib/retryChunkLoad";

/** A page that is never idle still gets its dialogs by then. */
const IDLE_TIMEOUT_MS = 5_000;
/** Safari has no requestIdleCallback; a short timer stands in for it. */
const NO_IDLE_CALLBACK_WAIT_MS = 2_000;

function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(run, NO_IDLE_CALLBACK_WAIT_MS);
  return () => window.clearTimeout(timer);
}

/**
 * A dialog or panel a page opens on a press, kept out of the page's first load
 * (docs/print-architecture.md, "What /print loads up front").
 *
 * It downloads once the page is idle and is then mounted closed, exactly as if it had been
 * imported. That is why this isn't `next/dynamic`: a dynamic component mounts a beat after the
 * press even when its code is already here, and an iPhone only opens the keyboard for a field
 * focused inside the press.
 *
 * Pressed before that, it says "Opening…" and arrives as soon as it can. A download that fails in
 * the background is nobody's problem until the press, which asks again.
 *
 * Something with no `open` prop, mounted only while it is wanted, counts as open.
 */
export function loadOnDemand<Props extends object>(load: () => Promise<ComponentType<Props>>): ComponentType<Props> {
  let Loaded: ComponentType<Props> | null = null;

  return function OnDemand(props: Props) {
    const wanted = (props as { open?: boolean }).open !== false;
    const [, setArrived] = useState(false);
    const [failure, setFailure] = useState<{ error: unknown } | null>(null);

    useEffect(() => {
      if (Loaded) return;
      let mounted = true;
      const arrive = (component: ComponentType<Props>) => {
        Loaded = component;
        if (mounted) setArrived(true);
      };
      const cancelIdle = wanted
        ? null
        : whenIdle(() => {
            load().then(arrive, () => {
              // Nobody asked for it yet: the press loads it again, with retries.
            });
          });
      if (wanted) {
        retryChunkLoad(load).then(arrive, (error: unknown) => {
          if (mounted) setFailure({ error });
        });
      }
      return () => {
        mounted = false;
        cancelIdle?.();
      };
    }, [wanted]);

    // The error page reloads for a chunk that can't be had (useReloadOnChunkError).
    if (failure) throw failure.error;
    if (Loaded) return <Loaded {...props} />;
    return wanted ? <OpeningStatus /> : null;
  };
}
