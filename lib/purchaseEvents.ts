import type { PaidPurchase } from "@/lib/recipePrinterPurchases";

/** The one-time cookbook purchase's door: only for books started before Studio. */
export const COOKBOOK_UNLOCK_TRIGGER = "cookbook_unlock";
/** /gift's own checkout, which no upgrade prompt opens. */
export const GIFT_TRIGGER = "gift_page";

/** The payment's id for `purchase_completed`, when checkout reported one. */
export function transactionOf({ paid }: { paid?: Pick<PaidPurchase, "transactionId"> }): { transactionId?: string } {
  return paid?.transactionId ? { transactionId: paid.transactionId } : {};
}
