// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { RecipeCollection } from "@/lib/book/collection";
import { CollectionEditor } from "@/app/print/features/collect/CollectionEditor";

const calls = vi.hoisted(() => ({ track: vi.fn(), status: vi.fn(), remember: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ track: calls.track }));
vi.mock("@/lib/collectionReferral", () => ({ rememberReferringCollection: calls.remember }));
vi.mock("@/lib/collections", () => ({
  collectionUrl: (token: string) => `https://x/c/${token}`,
  collectionStatusFor: calls.status,
  newCollectionKey: () => "key",
  reserveCollectionRead: vi.fn(),
  submitToCollection: vi.fn(),
}));
vi.mock("next/link", () => ({ default: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));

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
