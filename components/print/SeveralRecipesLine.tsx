"use client";

import { useEffect, useRef } from "react";
import { ChevronRightIcon, ICON_SIZE } from "@/components/icons";
import { track } from "@/lib/analytics";

/**
 * One quiet line under Change recipe's button, for a cook who has already
 * printed a few recipes one at a time today: Pro prints them together (Amelia,
 * 2026-12-30). They are doing by hand what Pro does, and most were never told.
 * It never opens anything by itself and is nowhere near Print.
 */
export function SeveralRecipesLine({ printed, onOpen }: { printed: number; onOpen: () => void }) {
  // Counted as seen once each time Change recipe opens.
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    track("several_recipes_line_shown", { printed_one_at_a_time: printed });
  }, [printed]);
  return (
    <button type="button" className="other-way mt-cp-3 flex-wrap touch:min-h-[44px]" data-several-recipes-line onClick={onOpen}>
      <span className="text-cp-small">More to print today?</span>
      <span className="other-way__action">
        Print them together with Pro
        <ChevronRightIcon size={ICON_SIZE.sm} />
      </span>
    </button>
  );
}
