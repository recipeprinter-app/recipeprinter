// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { CollectionDialog, type CollectionView } from "@/app/print/features/collect/CollectionDialog";
import type { CollectionSubmission } from "@/lib/book/collection";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/collections", () => ({ collectionUrl: (token: string) => `https://x/c/${token}` }));
vi.mock("@/app/print/features/collect/CollectionRecipeCard", () => ({ CollectionRecipeCard: () => null }));
vi.mock("@/app/print/features/collect/CollectionEditor", () => ({ CollectionEditor: () => null }));

beforeAll(() => {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

const sent = (id: string, note?: string): CollectionSubmission => ({
  id,
  itemId: `col-${id}`,
  recipe: { title: id, ingredients: [], instructions: [] },
  contributorName: "Carol",
  ...(note ? { note } : {}),
  photoUrls: [],
  method: "text",
  status: "pending",
  createdAtMs: 0,
});

it("adds the ticked recipes, with the note chosen while reading one, and stops at one that fails", async () => {
  const onApprove = vi.fn(async (s: CollectionSubmission, _options: { includeNote: boolean }) =>
    s.id === "Bars" ? ("failed" as const) : ("added" as const),
  );
  const onClose = vi.fn();
  function Collection() {
    const [view, setView] = useState<CollectionView>("list");
    return (
    <CollectionDialog
      projectId="p"
      bookTitle="Book"
      bookCoverUrl={null}
      bookPhotos={[]}
      ownerFirstName="Amelia"
      collection={{
        id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
        status: "open", token: "t", maxSubmissions: 300, submissionCount: 4,
      }}
      onSaved={() => {}}
      loaded
      inside={false}
      view={view}
      setView={setView}
      inbox={{ waiting: [sent("Pie", "From Gran"), sent("Soup"), sent("Bars"), sent("Stew")], added: [], declined: [], toMarkApproved: [] }}
      canCollect
      getStudio={() => {}}
      onApprove={onApprove}
      onSetStatus={async () => {}}
      onBack={() => (view === "list" ? onClose() : setView("list"))}
      onClose={onClose}
    />
    );
  }
  render(<Collection />);
  const add = () => fireEvent.click(document.querySelector(".import-source-commit button")!);

  // Nothing ticked: it says so and adds nothing.
  add();
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(onApprove).not.toHaveBeenCalled();

  for (const id of ["Pie", "Bars", "Stew"]) fireEvent.click(screen.getByRole("checkbox", { name: `Add ${id}` }));
  // Reading one keeps what is ticked, and going back doesn't close the dialog.
  fireEvent.click(screen.getByRole("button", { name: "Read Pie" }));
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(onClose).not.toHaveBeenCalled();

  add();
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  expect(onApprove.mock.calls.map(([s, o]) => [s.id, o.includeNote])).toEqual([["Pie", true], ["Bars", false]]);
});
