// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { RecipeCollection } from "@/lib/book/collection";
import { CollectionEditor } from "@/app/print/features/collect/CollectionEditor";

const calls = vi.hoisted(() => ({ track: vi.fn(), status: vi.fn(), remember: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ track: calls.track }));
const qr = vi.hoisted(() => ({ png: vi.fn() }));
vi.mock("@/lib/qrImage", () => ({ qrPng: qr.png }));
vi.mock("@/lib/collectionReferral", () => ({ rememberReferringCollection: calls.remember }));
vi.mock("@/lib/collections", () => ({
  collectionUrl: (token: string) => `https://x/c/${token}`,
  collectionStatusFor: calls.status,
  newCollectionKey: () => "key",
  reserveCollectionRead: vi.fn(),
  submitToCollection: vi.fn(),
}));
vi.mock("next/link", () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));

const onForm = { showing: false, onShow: () => {}, reading: null, content: null };

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

it("draws the page as it is typed, saves what it shows, and counts no visit", async () => {
  const onSubmit = vi.fn(async () => null);
  render(
    <CollectionEditor
      heading="Collect"
      initial={{ title: "Old title", message: "Old message", ownerName: "Amelia", coverUrl: null }}
      bookPhotos={[]}
      submitLabel="Save it"
      onSubmit={onSubmit}
      onClose={() => {}}
      recipes={onForm}
    />,
  );
  const page = within(screen.getByRole("group", { name: "Preview" }));
  fireEvent.change(document.querySelector("#collection-title")!, { target: { value: "Gran's book" } });
  fireEvent.change(document.querySelector("#collection-message")!, { target: { value: "Send yours" } });
  expect(page.getByText("Gran's book")).toBeTruthy();
  expect(page.getByText("Send yours")).toBeTruthy();

  fireEvent.click(screen.getByText("Save it"));
  await waitFor(() =>
    expect(onSubmit).toHaveBeenCalledWith(
      { title: "Gran's book", message: "Send yours", ownerName: "Amelia", coverUrl: null },
      true,
    ),
  );
  expect(calls.track).not.toHaveBeenCalled();
  expect(calls.status).not.toHaveBeenCalled();
  expect(calls.remember).not.toHaveBeenCalled();
});

it("shows the closed page as soon as it stops accepting, and closes nothing until Save", async () => {
  const onSubmit = vi.fn(async () => null);
  render(
    <CollectionEditor
      heading="Edit"
      collection={{
        id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
        status: "open", token: "t", maxSubmissions: 300, submissionCount: 2,
      }}
      initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }}
      bookPhotos={[]}
      submitLabel="Save it"
      onSubmit={onSubmit}
      onClose={() => {}}
      recipes={onForm}
    />,
  );
  const form = () => document.querySelector("#collection-name");
  const accepting = screen.getByRole("switch");
  expect(form()).toBeTruthy();
  fireEvent.click(accepting);
  expect(form()).toBeNull();
  fireEvent.click(accepting);
  expect(form()).toBeTruthy();
  fireEvent.click(accepting);
  expect(onSubmit).not.toHaveBeenCalled();

  fireEvent.click(screen.getByText("Save it"));
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.anything(), false));
});

it("shares a published page every way with its link in it, and has nothing to share before", () => {
  const editor = (collection?: RecipeCollection) =>
    render(
      <CollectionEditor
        heading="Edit"
        collection={collection}
        initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }}
        bookPhotos={[]}
        submitLabel="Save it"
        onSubmit={async () => null}
        onClose={() => {}}
        recipes={onForm}
      />,
    );
  editor();
  expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
  cleanup();

  editor({
    id: "p", projectId: "p", ownerUid: "u", title: "Mom & Dad's", message: "", ownerName: "Amelia", coverUrl: null,
    status: "open", token: "t", maxSubmissions: 300, submissionCount: 0,
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Share" }));
  const links = within(screen.getByRole("dialog")).getAllByRole("link") as HTMLAnchorElement[];
  expect(links.map((link) => link.href.split(/[:?]/)[0])).toEqual(["sms", "mailto", "https", "https", "https"]);
  for (const link of links) expect(decodeURIComponent(link.href)).toContain("https://x/c/t");
  // The & in the title stays in the message, not the end of it.
  expect(new URL(links[1]!.href).searchParams.get("body")).toContain("Mom & Dad's");
});

it("keeps what was typed while looking at what was sent, and Save in reach until it is saved", async () => {
  const onSubmit = vi.fn(async (): Promise<string | null> => "It didn't save.");
  function Editor() {
    const [showing, setShowing] = useState(true);
    return (
      <CollectionEditor
        heading="Edit"
        collection={{
          id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
          status: "open", token: "t", maxSubmissions: 300, submissionCount: 1,
        }}
        initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }}
        bookPhotos={[]}
        submitLabel="Save it"
        onSubmit={onSubmit}
        onClose={() => {}}
        recipes={{ showing, onShow: setShowing, reading: null, content: <p>Gran&apos;s soup</p> }}
      />
    );
  }
  render(<Editor />);
  const show = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const title = () => document.querySelector<HTMLInputElement>("#collection-title")!;
  // Nothing changed: the recipes have nothing to save.
  expect(screen.getByText("Gran's soup")).toBeTruthy();
  expect(screen.queryByText("Save it")).toBeNull();

  show("Edit form");
  expect(screen.queryByText("Gran's soup")).toBeNull();
  // Nor has the form, until something is different from what was saved.
  const canSave = () => !(screen.getByText("Save it") as HTMLButtonElement).disabled;
  expect(canSave()).toBe(false);
  fireEvent.change(title(), { target: { value: "Gran's book" } });
  expect(canSave()).toBe(true);
  fireEvent.change(title(), { target: { value: "Book" } });
  expect(canSave()).toBe(false);
  fireEvent.click(screen.getByRole("switch"));
  expect(canSave()).toBe(true);
  fireEvent.click(screen.getByRole("switch"));
  fireEvent.change(title(), { target: { value: "Gran's book" } });
  show("Collected recipes");
  // One that didn't save turns to the form, where it says so.
  fireEvent.click(screen.getByText("Save it"));
  await screen.findByRole("alert");
  expect(screen.queryByText("Gran's soup")).toBeNull();
  expect(title().value).toBe("Gran's book");

  onSubmit.mockResolvedValue(null);
  fireEvent.click(screen.getByText("Save it"));
  await waitFor(() => expect(canSave()).toBe(false));
  show("Collected recipes");
  await waitFor(() => expect(screen.queryByText("Save it")).toBeNull());
});

it("opens sharing once when published, and not again when changes are saved", async () => {
  const onSubmit = vi.fn(async () => null);
  render(
    <CollectionEditor
      heading="Edit"
      collection={{
        id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
        status: "open", token: "t", maxSubmissions: 300, submissionCount: 0,
      }}
      justPublished
      initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }}
      bookPhotos={[]}
      submitLabel="Save it"
      onSubmit={onSubmit}
      onClose={() => {}}
      recipes={onForm}
    />,
  );
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.change(document.querySelector("#collection-title")!, { target: { value: "Gran's book" } });
  const save = () => screen.getByText("Save it") as HTMLButtonElement;
  fireEvent.click(save());
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(save().disabled).toBe(true));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("without Studio has only what was sent: nothing to share, edit or save", () => {
  for (const canCollect of [true, false]) {
    render(
      <CollectionEditor
        heading="Edit"
        collection={{
          id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
          status: "open", token: "t", maxSubmissions: 300, submissionCount: 1,
        }}
        canCollect={canCollect}
        initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }}
        bookPhotos={[]}
        submitLabel="Save it"
        onSubmit={async () => null}
        onClose={() => {}}
        recipes={{ showing: false, onShow: () => {}, reading: null, content: <p>Gran&apos;s soup</p> }}
      />,
    );
    const name = canCollect ? "Studio" : "no Studio";
    for (const control of ["Share", "Edit form", "Save it", "Preview"]) {
      expect(screen.queryAllByRole("button", { name: control }).length > 0, `${name}, ${control}`).toBe(canCollect);
    }
    expect(Boolean(screen.queryByText("Gran's soup")), name).toBe(!canCollect);
    cleanup();
  }
});

it("replaces a link only once it's confirmed, and never one just made or without a plan", async () => {
  const collection: RecipeCollection = {
    id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
    status: "open", token: "t", maxSubmissions: 2, submissionCount: 2,
  };
  const onNewLink = vi.fn(async (): Promise<string | null> => "Try again.");
  const open = (props: Partial<Parameters<typeof CollectionEditor>[0]>) => {
    cleanup();
    render(
      <CollectionEditor
        heading="Edit" collection={collection} onNewLink={onNewLink} bookPhotos={[]} submitLabel="Save it"
        initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }}
        onSubmit={async () => null} onClose={() => {}} recipes={onForm} {...props}
      />,
    );
    // Without a plan there is no sharing at all.
    if (!props.justPublished && props.canCollect !== false) fireEvent.click(screen.getByRole("button", { name: "Share" }));
  };
  for (const props of [{ justPublished: true }, { canCollect: false }]) {
    open(props);
    expect(screen.queryByRole("button", { name: "Get a new link" })).toBeNull();
  }
  open({});
  const ask = () => fireEvent.click(screen.getByRole("button", { name: "Get a new link" }));
  ask();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onNewLink).not.toHaveBeenCalled();
  ask();
  fireEvent.click(screen.getAllByRole("button", { name: "Get a new link" }).at(-1)!);
  expect((await screen.findByRole("alert")).textContent).toBe("Try again.");
  expect(onNewLink).toHaveBeenCalledTimes(1);
});

it("previews a full page only while nothing declined has made room", () => {
  const form = (counts: { submissionCount: number; linkStartCount?: number; declined: number }) => {
    cleanup();
    const { declined, ...count } = counts;
    render(
      <CollectionEditor
        heading="Edit" declined={declined} bookPhotos={[]} submitLabel="Save it"
        collection={{
          id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
          status: "open", token: "t", maxSubmissions: 2, ...count,
        }}
        initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }}
        onSubmit={async () => null} onClose={() => {}} recipes={onForm}
      />,
    );
    return document.querySelector("#collection-name") !== null;
  };
  expect(form({ submissionCount: 2, declined: 0 })).toBe(false);
  expect(form({ submissionCount: 2, declined: 1 })).toBe(true);
  // The link's own total, which a new link starts again.
  expect(form({ submissionCount: 6, declined: 6 })).toBe(false);
  expect(form({ submissionCount: 6, linkStartCount: 6, declined: 6 })).toBe(true);
});

it("gives the link itself as a QR code, and a way on when it can't be drawn", async () => {
  const collection: RecipeCollection = {
    id: "p", projectId: "p", ownerUid: "u", title: "Emma's shower", message: "", ownerName: "Amelia", coverUrl: null,
    status: "open", token: "t", maxSubmissions: 300, submissionCount: 0,
  };
  qr.png.mockRejectedValueOnce(new Error("no canvas")).mockResolvedValue("data:image/png;base64,QR");
  render(
    <CollectionEditor
      heading="Edit" collection={collection} bookPhotos={[]} submitLabel="Save it" recipes={onForm}
      initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }} onSubmit={async () => null} onClose={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Share" }));
  fireEvent.click(await screen.findByRole("button", { name: "QR code" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect((await screen.findByRole("img", { name: /QR code/ })).getAttribute("src")).toBe("data:image/png;base64,QR");
  // Nothing added to the link to tell a scan from a press.
  expect(qr.png.mock.calls).toEqual([["https://x/c/t"], ["https://x/c/t"]]);
  const download = screen.getByRole("link", { name: "Download image" }) as HTMLAnchorElement;
  expect([download.download.endsWith(".png"), download.getAttribute("href")]).toEqual([true, "data:image/png;base64,QR"]);
  fireEvent.click(download);
  expect(calls.track).toHaveBeenCalledWith("collection_shared", { collectionId: "p", method: "qr" });
  // Closing it goes back to the other ways to share.
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(await screen.findByRole("button", { name: "QR code" })).toBeTruthy();
});

it("turns emails off or on with Save, and has no switch until it knows which it is", async () => {
  const onSubmit = vi.fn(async () => null);
  const editor = (emails: boolean | null) => (
    <CollectionEditor
      heading="Recipe collection"
      collection={{
        id: "p", projectId: "p", ownerUid: "u", title: "Book", message: "", ownerName: "Amelia", coverUrl: null,
        status: "open", token: "t", maxSubmissions: 300, submissionCount: 0,
      }}
      emails={emails}
      initial={{ title: "Book", message: "", ownerName: "Amelia", coverUrl: null }}
      bookPhotos={[]}
      submitLabel="Save"
      onSubmit={onSubmit}
      onClose={() => {}}
      recipes={onForm}
    />
  );
  const { rerender } = render(editor(null));
  expect(screen.queryByRole("switch", { name: /email/i })).toBeNull();
  rerender(editor(true));
  const save = screen.getByRole("button", { name: "Save" });
  expect(save).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("switch", { name: /email/i }));
  fireEvent.click(save);
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.anything(), true, false));
  // Saved: the page gives back what it is now, and there is nothing left to save.
  rerender(editor(false));
  await waitFor(() => expect(save).toHaveProperty("disabled", true));
});
