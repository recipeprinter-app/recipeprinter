"use client";

import { recipePrinterUserPath } from "@/lib/firebase/recipePrinterPaths";
import { withServerReadDeadline } from "@/lib/serverReadDeadline";

/**
 * How many recipes people sent (Collect recipes) wait in each of an account's
 * cookbooks, by project id, for the badge on Projects. Cookbooks with none are
 * left out. One list and a count per collection that was ever sent anything,
 * as plain requests (lib/projectsPageReads.test.ts says why), so no recipe is
 * downloaded to count it.
 *
 * Rejects when the collections couldn't be read. One whose own count couldn't
 * be is left out: no badge is a thing missed for now, never a wrong number.
 */
export async function loadWaitingCounts(uid: string): Promise<Map<string, number>> {
  const read = async () => {
    const { getOneShotDb, readCollectionOnce } = await import("@/lib/firebase/oneShot");
    const path = [...recipePrinterUserPath(uid), "collections"] as const;
    const sentTo = (await readCollectionOnce(path)).docs.filter((entry) => Number(entry.data().submissionCount) > 0);
    if (sentTo.length === 0) return new Map<string, number>();
    const db = await getOneShotDb();
    const { collection, getCount, query, where } = await import("firebase/firestore/lite");
    const counts = await Promise.all(
      sentTo.map(async ({ id }) => {
        const pending = query(collection(db, ...path, id, "submissions"), where("status", "==", "pending"));
        const count = await getCount(pending).then((answer) => answer.data().count, () => 0);
        return [id, count] as const;
      }),
    );
    return new Map(counts.filter(([, count]) => count > 0));
  };
  return withServerReadDeadline(read(), () => {});
}
