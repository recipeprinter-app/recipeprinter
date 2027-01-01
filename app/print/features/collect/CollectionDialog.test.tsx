// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { CollectionDialog, type CollectionView } from "@/app/print/features/collect/CollectionDialog";
import { CollectionInbox } from "@/app/print/features/collect/CollectionInbox";
import type { CollectionSubmission, RecipeCollection } from "@/lib/book/collection";

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
const calls = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), setStatus: vi.fn(), replaceLink: vi.fn(), emailsOn: vi.fn(async () => true as boolean | null), setEmails: vi.fn() }));
vi.mock("@/lib/collections", () => ({
  collectionUrl: (token: string) => `https://x/c/${token}`,
  createCollection: calls.create,
  updateCollection: calls.update,
  setCollectionStatus: calls.setStatus,
  replaceCollectionLink: calls.replaceLink,
  collectionEmailsOn: calls.emailsOn,
  setCollectionEmails: calls.setEmails,
  collectionLookedAt: async () => {},
}));
// Its Save, with the switch on or off, and its two sides.
vi.mock("@/app/print/features/collect/CollectionEditor", () => ({
  CollectionEditor: ({ collection, onNewLink, onSubmit, justPublished, recipes, onClose }: {
    collection?: RecipeCollection;
    onNewLink?: () => Promise<string | null>;
    onSubmit: (details: object, accepting: boolean) => void;
    justPublished?: boolean;
    recipes?: { showing: boolean; onShow: (show: boolean) => void; content: React.ReactNode };
    onClose: () => void;
  }) => (
    <>
      <button onClick={onClose}>Back</button>
      <button onClick={async (event) => { event.currentTarget.title = String(await onNewLink?.()); }}>New link for {collection?.token}</button>
      {justPublished ? <p>Sharing</p> : null}
      <p>Showing {recipes?.showing ? "recipes" : "form"}</p>
      {recipes?.showing ? recipes.content : null}
      {recipes ? <button onClick={() => recipes.onShow(false)}>To form</button> : null}
      {recipes ? <button onClick={() => recipes.onShow(true)}>To recipes</button> : null}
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
      onChangesSaved={() => {}}
      loaded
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
    const setView = vi.fn();
    const onChangesSaved = vi.fn();
    render(
      <CollectionDialog
        projectId="p"
        bookTitle="Book"
        bookCoverUrl={null}
        bookPhotos={[]}
        ownerFirstName="Amelia"
        collection={collection}
        onSaved={() => {}}
        onChangesSaved={onChangesSaved}
        loaded
          view="form"
        setView={setView}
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
    fireEvent.click(screen.getByText(press));
    await waitFor(() => expect(studio ? getStudio : onChangesSaved, name).toHaveBeenCalled());
    expect(calls.update, name).toHaveBeenCalledTimes(1);
    expect(calls.setStatus.mock.calls.map((call) => call[1]), name).toEqual(sets ? [sets] : []);
    expect(getStudio, name).toHaveBeenCalledTimes(studio ? 1 : 0);
    // Says so only when all of it saved, and stays where it was pressed.
    expect(onChangesSaved, name).toHaveBeenCalledTimes(studio ? 0 : 1);
    expect(setView, name).not.toHaveBeenCalled();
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
        canCollect
        inbox={{ waiting: [], added: [sent("Pie")], declined, toMarkApproved: [] }}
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

it("opens on the form while it is made, offers to share it once published, and stays on the form when saved again", async () => {
  const made: RecipeCollection = {
    id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
    status: "open", token: "t", maxSubmissions: 300, submissionCount: 0,
  };
  calls.create.mockResolvedValue({ status: "ok", collection: made });
  calls.update.mockReset().mockResolvedValue({ status: "ok", collection: made });
  const onChangesSaved = vi.fn();
  function Collection() {
    const [collection, setCollection] = useState<RecipeCollection | null>(null);
    const [view, setView] = useState<CollectionView>("list");
    return (
      <CollectionDialog
        projectId="p"
        bookTitle="Book"
        bookCoverUrl={null}
        bookPhotos={[]}
        ownerFirstName="Amelia"
        collection={collection}
        onSaved={setCollection}
        onChangesSaved={onChangesSaved}
        loaded
        view={view}
        setView={setView}
        inbox={{ waiting: [], added: [], declined: [], toMarkApproved: [] }}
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
  render(<Collection />);
  expect(screen.getByText("Showing form")).toBeTruthy();
  expect(screen.queryByText("Sharing")).toBeNull();
  // Where the recipes will be can be looked at first, with no link to share yet.
  fireEvent.click(screen.getByText("To recipes"));
  expect(screen.getByText("Showing recipes")).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByText("Save open"));
  await screen.findByText("Sharing");
  expect(screen.getByText("Showing form")).toBeTruthy();
  // Publishing says so by offering to share; a save after it has only the toast.
  expect(onChangesSaved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Save open"));
  await waitFor(() => expect(onChangesSaved).toHaveBeenCalledTimes(1));
  expect(screen.getByText("Showing form")).toBeTruthy();
});

it("shows a replaced link at once, though the live copy still has the dead one", async () => {
  const live: RecipeCollection = {
    id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
    status: "open", token: "old", maxSubmissions: 300, submissionCount: 0,
  };
  const getStudio = vi.fn();
  const dialog = (collection: RecipeCollection) => (
    <CollectionDialog
      projectId="p" bookTitle="Book" bookCoverUrl={null} bookPhotos={[]} ownerFirstName="Amelia"
      collection={collection} onSaved={() => {}} onChangesSaved={() => {}} loaded view="list" setView={() => {}}
      inbox={{ waiting: [sent("Pie")], added: [], declined: [], toMarkApproved: [] }}
      canCollect getStudio={getStudio} onApprove={async () => "added"} onDecline={async () => {}}
      onRestore={async () => {}} onBack={() => {}} onClose={() => {}}
    />
  );
  const { rerender } = render(dialog(live));
  const press = (token: string) => fireEvent.click(screen.getByText(`New link for ${token}`));

  // Refused or unanswered: the link is the one they had, and they're told.
  for (const failure of [async () => ({ status: "rate_limited" }), async () => Promise.reject(new Error("offline"))]) {
    calls.replaceLink.mockReset().mockImplementation(failure);
    press("old");
    await waitFor(() => expect(screen.getByText("New link for old").title).toMatch(/again/));
    screen.getByText("New link for old").title = "";
  }
  calls.replaceLink.mockReset().mockResolvedValue({ status: "ok", collection: { ...live, token: "new" } });
  press("old");
  await screen.findByText("New link for new");
  // Then the live copy has it, and later ones after that.
  rerender(dialog({ ...live, token: "new" }));
  expect(screen.getByText("New link for new")).toBeTruthy();
  rerender(dialog({ ...live, token: "newer" }));
  expect(screen.getByText("New link for newer")).toBeTruthy();
});
