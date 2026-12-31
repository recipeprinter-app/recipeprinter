// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { CollectionDialog } from "@/app/print/features/collect/CollectionDialog";
import type { CollectionSubmission } from "@/lib/book/collection";
import { recordingPrivacy } from "@/lib/collectionPrivacy";

/**
 * What a session recording of the organizer's review holds, asked of PostHog's
 * own recorder: nothing a contributor said about themselves, and everything
 * else, so a recording still shows what the organizer saw and pressed.
 */
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/collections", () => ({ collectionUrl: (token: string) => `https://x/c/${token}` }));
vi.mock("@/app/print/features/collect/CollectionEditor", () => ({ CollectionEditor: () => null }));

type Record = (options: object) => () => void;
let record: Record;
beforeAll(async () => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  await import("posthog-js/dist/posthog-recorder.js");
  record = (window as unknown as { __PosthogExtensions__: { rrweb: { record: Record } } }).__PosthogExtensions__.rrweb.record;
});
afterEach(cleanup);

const PHOTO = "https://firebasestorage.googleapis.com/v0/b/x/o/recipeprinter%2Fcollections%2Fu%2Fp%2Fphoto.jpg?token=SECRETPHOTO";
const sent = (id: string, status: "pending" | "declined"): CollectionSubmission => ({
  id,
  itemId: `col-${id}`,
  recipe: { title: `${id} pie`, ingredients: [{ raw: "3 apples" }], instructions: [{ step: 1, text: "Bake it" }], servings: "6" },
  contributorName: "Clementine Rowe",
  note: "Grandpa's favourite at Thanksgiving",
  photoUrls: [PHOTO],
  method: "text",
  status,
  createdAtMs: 0,
});

/** Everything the recorder would send for the page as it is, and for `change` while it watches. */
async function recordingOf(change: () => void = () => {}): Promise<string> {
  const events: unknown[] = [];
  const stop = record({ emit: (event: unknown) => events.push(event), ...recordingPrivacy("/print") });
  change();
  await new Promise((resolve) => setTimeout(resolve, 50));
  stop();
  return JSON.stringify(events);
}

function Review({ reading }: { reading: boolean }) {
  const apple = sent("Apple", "pending");
  return (
    <CollectionDialog
      projectId="p"
      bookTitle="Book"
      bookCoverUrl={null}
      bookPhotos={[]}
      ownerFirstName="Amelia"
      collection={{
        id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
        status: "open", token: "t", maxSubmissions: 300, submissionCount: 2,
      }}
      onSaved={() => {}}
      loaded
      inside={false}
      view={reading ? { read: "Apple" } : "list"}
      setView={() => {}}
      inbox={{ waiting: [apple], declined: [sent("Cherry", "declined")], added: [], toMarkApproved: [] }}
      canCollect
      getStudio={() => {}}
      onApprove={async () => "added"}
      onDecline={async () => {}}
      onRestore={async () => {}}
      onBack={() => {}}
      onClose={() => {}}
    />
  );
}

const PRIVATE = [/Clementine|Rowe/, /Grandpa|Thanksgiving/, /SECRETPHOTO/];

it("hides who sent a recipe, their note and their photos, and shows the rest", async () => {
  // Each view as it's opened while recording, and as a recording that starts on it finds it.
  for (const [reading, shown] of [
    [false, ["Apple pie", "left a note", "Add to cookbook", "Declined recipes", "Cherry pie", "Bring back"]],
    [true, ["Apple pie", "3 apples", "Bake it", "Serves 6", "Message from", "Submitted photo", "Decline", "Add to cookbook"]],
  ] as const) {
    const opened = await recordingOf(() => {
      render(<Review reading={reading} />);
      if (!reading) screen.getByRole("button", { name: /Declined recipes/ }).click();
    });
    const found = await recordingOf();
    // Not a view that drew nothing.
    expect(document.body.textContent).toContain("Clementine Rowe");
    for (const recording of [opened, found]) {
      for (const secret of PRIVATE) expect(recording, String(secret)).not.toMatch(secret);
    }
    for (const text of shown) expect(found, text).toContain(text);
    // A press on a photo lands on the button or link around it, which is recorded.
    for (const photo of document.querySelectorAll("[data-contributed-photo]")) {
      expect(photo.className).toContain("pointer-events-none");
      expect(photo.closest("button, a")).toBeTruthy();
    }
    cleanup();
  }
});
