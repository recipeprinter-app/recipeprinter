// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { CollectionDialog, type CollectionView } from "@/app/print/features/collect/CollectionDialog";
import { CollectionInbox } from "@/app/print/features/collect/CollectionInbox";
import type { CollectionSubmission } from "@/lib/book/collection";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
const calls = vi.hoisted(() => ({ update: vi.fn(), setStatus: vi.fn() }));
vi.mock("@/lib/collections", () => ({
  collectionUrl: (token: string) => `https://x/c/${token}`,
  updateCollection: calls.update,
  setCollectionStatus: calls.setStatus,
}));
// Its Save, with the switch on or off.
vi.mock("@/app/print/features/collect/CollectionEditor", () => ({
  CollectionEditor: ({ onSubmit }: { onSubmit: (details: object, accepting: boolean) => void }) => (
    <>
      <button onClick={() => onSubmit({ title: "New" }, true)}>Save open</button>
      <button onClick={() => onSubmit({ title: "New" }, false)}>Save closed</button>
    </>
  ),
}));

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
      onDecline={async () => {}}
      onRestore={async () => {}}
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
  // One didn't go in, so it stays open to try again. Once all of them have, it
  // closes, as every other way of adding recipes does.
  expect(onClose).not.toHaveBeenCalled();
  onApprove.mockResolvedValue("added");
  add();
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Read Soup" }));
  fireEvent.click(screen.getByRole("button", { name: "Decline" }));
  await screen.findByRole("button", { name: "Read Soup" });
  expect(onClose).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Read Soup" }));
  fireEvent.click(screen.getByRole("button", { name: "Add to cookbook" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
});

it("saves whether it takes recipes only when that changed, and asks for Studio to reopen without it", async () => {
  const cases = [
    { status: "open", canCollect: true, press: "Save open", sets: null, studio: false },
    { status: "open", canCollect: true, press: "Save closed", sets: "closed", studio: false },
    { status: "closed", canCollect: true, press: "Save open", sets: "open", studio: false },
    { status: "closed", canCollect: true, press: "Save closed", sets: null, studio: false },
    // Paused: left off, it collects again by itself once they have Studio.
    { status: "open", canCollect: false, press: "Save closed", sets: null, studio: false },
    { status: "open", canCollect: false, press: "Save open", sets: null, studio: true },
    { status: "closed", canCollect: false, press: "Save open", sets: null, studio: true },
  ] as const;
  for (const { status, canCollect, press, sets, studio } of cases) {
    const collection = {
      id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
      status, token: "t", maxSubmissions: 300, submissionCount: 0,
    };
    calls.update.mockReset().mockResolvedValue({ status: "ok", collection });
    calls.setStatus.mockReset().mockResolvedValue({ status: "ok", collection });
    const getStudio = vi.fn();
    render(
      <CollectionDialog
        projectId="p"
        bookTitle="Book"
        bookCoverUrl={null}
        bookPhotos={[]}
        ownerFirstName="Amelia"
        collection={collection}
        onSaved={() => {}}
        loaded
        inside={false}
        view="list"
        setView={() => {}}
        inbox={{ waiting: [], added: [], declined: [], toMarkApproved: [] }}
        canCollect={canCollect}
        getStudio={getStudio}
        onApprove={async () => "added"}
        onDecline={async () => {}}
        onRestore={async () => {}}
        onBack={() => {}}
        onClose={() => {}}
      />,
    );
    const name = `${status}, ${canCollect ? "" : "no "}plan, ${press}`;
    fireEvent.click(screen.getByRole("button", { name: /edit page/i }));
    fireEvent.click(screen.getByText(press));
    await waitFor(() => (studio ? expect(getStudio, name).toHaveBeenCalled() : expect(screen.queryByText(press), name).toBeNull()));
    expect(calls.update, name).toHaveBeenCalledTimes(1);
    expect(calls.setStatus.mock.calls.map((call) => call[1]), name).toEqual(sets ? [sets] : []);
    expect(getStudio, name).toHaveBeenCalledTimes(studio ? 1 : 0);
    cleanup();
  }
});

it("lists declined recipes to bring back only when there are some, and never the added ones", () => {
  const onRestore = vi.fn(async () => {});
  const show = (declined: CollectionSubmission[]) =>
    render(
      <CollectionInbox
        collection={{
          id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
          status: "open", token: "t", maxSubmissions: 300, submissionCount: 2,
        }}
        inbox={{ waiting: [], added: [sent("Pie")], declined, toMarkApproved: [] }}
        onEditPage={() => {}}
        selected={new Set()}
        onSelect={() => {}}
        onOpen={() => {}}
        onApprove={async () => "added"}
        onAdded={() => {}}
        onRestore={onRestore}
      />,
    );
  show([]);
  expect(screen.queryByRole("button", { expanded: false })).toBeNull();
  cleanup();

  const soup = sent("Soup");
  show([soup]);
  expect(screen.queryByText("Soup")).toBeNull();
  fireEvent.click(screen.getByRole("button", { expanded: false }));
  expect(screen.queryByText("Pie")).toBeNull();
  fireEvent.click(within(screen.getByRole("listitem")).getByRole("button"));
  expect(onRestore).toHaveBeenCalledWith(soup);
});
