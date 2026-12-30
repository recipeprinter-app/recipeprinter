import { track } from "@/lib/analytics";
import type { ImportTab, QueueItem } from "@/types/recipe";

/** The failed import whose card the cook last pressed a way on from. */
let pressedFrom: string | null = null;

/** A failed card's button was pressed. `way` is the tab it opens, or "other"
    for the dialog as it was. */
export function recoveryPressed(failed: Pick<QueueItem, "id" | "errorCode" | "errorReason">, way: ImportTab | "other") {
  pressedFrom = failed.id;
  track("import_recovery_pressed", {
    importId: failed.id,
    way,
    ...(failed.errorCode ? { category: failed.errorCode } : {}),
    ...(failed.errorReason ? { reason: failed.errorReason } : {}),
  });
}

/** For the next import to say which failure it makes up for, once. */
export function takeRecovery(): { recoveredFrom?: string } {
  const importId = pressedFrom;
  pressedFrom = null;
  return importId ? { recoveredFrom: importId } : {};
}
