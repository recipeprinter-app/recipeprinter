"use client";

import { useEffect, useState, type ComponentType } from "react";
import { OpeningStatus } from "@/components/OpeningStatus";
import { retryChunkLoad } from "@/lib/retryChunkLoad";

/**
 * A dialog or panel a page opens on a press, kept out of the page's first load
 * (docs/print-architecture.md, "What /print loads up front").
 *
 * Its download starts the moment the page's own script runs, so the page never waits for it and it
 * is nearly always here before there is a button to press. Any later is too late: waiting for the
 * page to mount, or to go idle, put it behind the theme fonts and art, and a quick first press on a
 * slow phone waited 3 to 4 seconds (measured 2026-12-30).
 *
 * Once here it is mounted closed, exactly as if it had been imported. That is why this isn't
 * `next/dynamic`: a dynamic component mounts a beat after the press even when its code is already
 * here, and an iPhone only opens the keyboard for a field focused inside the press.
 *
 * Pressed sooner, it says "Opening…" and arrives as soon as it can. An early download that fails is
 * nobody's problem until the press, which asks again.
 *
 * Something with no `open` prop, mounted only while it is wanted, counts as open.
 */
export function loadOnDemand<Props extends object>(load: () => Promise<ComponentType<Props>>): ComponentType<Props> {
  let Loaded: ComponentType<Props> | null = null;
  const keep = (component: ComponentType<Props>) => {
    Loaded = component;
  };
  // Null once it has failed, so the press makes a new request.
  let early: Promise<void> | null = null;
  if (typeof window !== "undefined") {
    early = load().then(keep, () => {
      early = null;
    });
  }

  return function OnDemand(props: Props) {
    const wanted = (props as { open?: boolean }).open !== false;
    const [arrived, setArrived] = useState(Loaded !== null);
    const [failure, setFailure] = useState<{ error: unknown } | null>(null);

    useEffect(() => {
      if (arrived) return;
      let mounted = true;
      const arrive = () => {
        if (mounted && Loaded) setArrived(true);
      };
      const ask = async () => {
        await early;
        if (!Loaded && wanted) await retryChunkLoad(load).then(keep);
        arrive();
      };
      ask().catch((error: unknown) => {
        if (mounted) setFailure({ error });
      });
      return () => {
        mounted = false;
      };
    }, [arrived, wanted]);

    // Escape takes back a press that hasn't been answered yet, as it would close the dialog.
    const { onClose } = props as { onClose?: () => void };
    const opening = wanted && !arrived;
    useEffect(() => {
      if (!opening || !onClose) return;
      const takeBack = (event: KeyboardEvent) => {
        if (event.key === "Escape") onClose();
      };
      window.addEventListener("keydown", takeBack);
      return () => window.removeEventListener("keydown", takeBack);
    }, [opening, onClose]);

    // The error page reloads for a chunk that can't be had (useReloadOnChunkError).
    if (failure) throw failure.error;
    if (arrived && Loaded) return <Loaded {...props} />;
    return wanted ? <OpeningStatus /> : null;
  };
}
