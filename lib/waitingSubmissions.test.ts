import { beforeEach, expect, it, vi } from "vitest";

const cloud = vi.hoisted(() => ({ collections: [] as Array<{ id: string; count: number; pending: number | null }>, counted: [] as string[] }));
vi.mock("@/lib/firebase/oneShot", () => ({
  getOneShotDb: async () => ({}),
  readCollectionOnce: async () => ({
    docs: cloud.collections.map(({ id, count }) => ({ id, data: () => ({ submissionCount: count }) })),
  }),
}));
vi.mock("firebase/firestore/lite", () => ({
  collection: (_db: unknown, ...path: string[]) => path.join("/"),
  where: (...clause: unknown[]) => clause.join(" "),
  query: (path: string, clause: string) => ({ path, clause }),
  getCount: async ({ path, clause }: { path: string; clause: string }) => {
    const id = path.split("/").at(-2)!;
    cloud.counted.push(id);
    expect(clause).toBe("status == pending");
    const { pending } = cloud.collections.find((entry) => entry.id === id)!;
    if (pending === null) throw new Error("unavailable");
    return { data: () => ({ count: pending }) };
  },
}));

import { loadWaitingCounts } from "@/lib/waitingSubmissions";

beforeEach(() => {
  cloud.counted = [];
});

it("counts only what waits, only where something was sent, and leaves out a count it couldn't read", async () => {
  cloud.collections = [
    { id: "waiting", count: 5, pending: 2 },
    { id: "all-decided", count: 3, pending: 0 },
    { id: "nothing-sent", count: 0, pending: 0 },
    { id: "unreadable", count: 4, pending: null },
  ];
  expect([...(await loadWaitingCounts("amelia"))]).toEqual([["waiting", 2]]);
  expect(cloud.counted).not.toContain("nothing-sent");
});
