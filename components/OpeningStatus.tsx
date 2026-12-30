"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ICON_SIZE, SpinnerIcon } from "@/components/icons";

/** Long enough that a dialog arriving at its usual speed never flashes this. */
const SHOW_AFTER_MS = 400;

/**
 * What a press shows while the dialog it asked for is still downloading: the
 * `loading` of every `dynamic()` dialog a press opens (docs/design-system.md,
 * "A press always lands"). Without it a slow connection looked like a dead
 * button. It takes no presses of its own.
 */
export function OpeningStatus() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return createPortal(
    <p
      role="status"
      className="no-print pointer-events-none fixed inset-x-0 bottom-cp-5 z-[var(--z-toast)] mx-auto flex w-fit items-center gap-cp-2 rounded border border-line bg-card px-cp-4 py-cp-2 text-cp-small text-ink"
    >
      <SpinnerIcon size={ICON_SIZE.sm} />
      Opening…
    </p>,
    document.body,
  );
}
