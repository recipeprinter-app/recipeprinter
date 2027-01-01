// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { httpsCallable } from "firebase/functions";
import { ContributorFlow } from "@/app/c/ContributorFlow";
import type { CollectionState } from "@/lib/book/collection";
import { getFns } from "@/lib/firebase/functions";

/* What a contributor keeps, and is told, when sending goes wrong. The page, its
   list and lib/collections are real; behind them is a server that answers as
   CookPilot's `submit` does: a recipe is stored once per submissionKey, and one
   already stored answers "ok" whatever the collection's state is now. */

type Reply = "ok" | "refused" | "lost" | "hangs" | "stored, then hangs";
interface Sent {
  op: string;
  submissionKey: string;
  recipe: { title: string };
  photos: string[];
  note: string;
}
const server = { state: "open" as CollectionState | "not_found", replies: [] as Reply[], submits: 0, stored: new Map<string, Sent>() };
const replyNext = (...replies: Reply[]) => server.replies.push(...replies);
const stored = () => [...server.stored.values()];

// Spied, not replaced by a factory: vitest hands the real module to the second
// of two overlapping `import()`s of a factory's, and two tabs overlap.
vi.mock("@/lib/firebase/functions", { spy: true });
vi.mock("firebase/functions", { spy: true });
vi.mocked(getFns).mockReturnValue({} as never);
// A callable's own 70 s limit starts only once it has its sign-in and App Check
// tokens, so a call can wait for good. "hangs" is that.
vi.mocked(httpsCallable).mockReturnValue((async (data: Sent) => {
  if (data.op === "status") return { data: { status: server.state } };
  if (data.op === "reserveParse") return { data: { status: server.state === "open" ? "ok" : server.state } };
  server.submits += 1;
  const reply = server.replies.shift() ?? "ok";
  if (reply === "refused") throw new Error("unavailable");
  if (reply === "hangs") return new Promise(() => {});
  if (!server.stored.has(data.submissionKey)) {
    if (server.state !== "open") return { data: { status: server.state } };
    server.stored.set(data.submissionKey, data);
  }
  if (reply === "lost") throw new Error("deadline-exceeded");
  if (reply === "stored, then hangs") return new Promise(() => {});
  return { data: { status: "ok", submissionId: data.submissionKey } };
}) as never);
vi.mock("@/components/CookPilotAuth", () => ({ useCookPilotAuth: () => ({ user: null, ready: true }) }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), truncateReason: String }));
vi.mock("@/lib/collectionReferral", () => ({ rememberReferringCollection: vi.fn() }));
const read = vi.hoisted(() => vi.fn());
vi.mock("@/lib/collectionRead", () => ({
  methodOf: () => "text",
  sendablePhoto: async () => [],
  readForCollection: read,
  pickedPhoto: async () => "data:image/jpeg;base64,eA==",
  croppedPhoto: async (photo: string) => photo,
}));

const PHOTO = "data:image/jpeg;base64,cGll";

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  Object.assign(server, { state: "open", replies: [], submits: 0, stored: new Map() });
  read.mockReset().mockImplementation(async ({ text }: { text: string }) => ({
    recipes: [{ title: text.split("\n")[0], ingredients: [{ raw: "salt" }], instructions: [] }],
    photos: [PHOTO],
  }));
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const open = () =>
  render(
    <ContributorFlow
      token="t"
      link={{ collectionId: "c", title: "Book", message: "", ownerName: "Amelia", coverUrl: null, status: "open" }}
    />,
  );
/** The tab reloads: what was in memory is gone, what it stored is not. */
async function reload() {
  window.dispatchEvent(new Event("pagehide"));
  cleanup();
  open();
  await act(async () => {});
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const send = () => press(/^Send/);
const listed = () => screen.queryAllByRole("button", { name: /^Remove / }).map((button) => button.getAttribute("aria-label")!.slice(7));
const thanked = () => screen.findByRole("button", { name: /^Send (another|more)/ });

async function arrive() {
  open();
  await act(async () => {});
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
}
async function add(title: string) {
  if (listed().length > 0) press("Add another recipe");
  press("Type it out");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: `${title}\nsalt and plenty of water` } });
  press("Add recipe");
  await waitFor(() => expect(listed()).toContain(title));
}

it("keeps a recipe whose send failed, and sending it again stores it and its photo once", async () => {
  // Never arrived, or arrived with its answer lost: the page can't tell which.
  for (const reply of ["refused", "lost"] as const) {
    await arrive();
    await add("Soup");
    replyNext(reply);
    send();
    await screen.findByRole("alert");
    expect(listed(), reply).toEqual(["Soup"]);
    send();
    await thanked();
    expect(stored(), reply).toMatchObject([{ recipe: { title: "Soup" }, photos: [PHOTO] }]);
    cleanup();
    sessionStorage.clear();
    server.stored.clear();
  }
});

it("stops waiting for a send nobody answers, with the recipe still there", async () => {
  await arrive();
  await add("Soup");
  replyNext("hangs");
  vi.useFakeTimers();
  send();
  await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(listed()).toEqual(["Soup"]);
});

it("sends once however often Send is pressed, and once from two tabs", async () => {
  await arrive();
  await add("Soup");
  send();
  send();
  send();
  await thanked();
  expect(server.submits).toBe(1);
  cleanup();

  // A duplicated tab starts with a copy of what the first one stored.
  await arrive();
  await add("Stew");
  window.dispatchEvent(new Event("pagehide"));
  open();
  await act(async () => {});
  const both = screen.getAllByRole("button", { name: /^Send/ });
  expect(both).toHaveLength(2);
  both.forEach((button) => fireEvent.click(button));
  await waitFor(() => expect(screen.getAllByRole("button", { name: /^Send another/ })).toHaveLength(2));
  expect(stored().map((s) => s.recipe.title)).toEqual(["Soup", "Stew"]);
});

it("brings the recipe back after a reload mid-send, and sends it once", async () => {
  for (const reply of ["hangs", "stored, then hangs"] as const) {
    await arrive();
    await add("Soup");
    press(/memory/i);
    fireEvent.change(screen.getByLabelText(/memory/i), { target: { value: "Every Sunday" } });
    replyNext(reply);
    send();
    await waitFor(() => expect(server.submits).toBeGreaterThan(0));
    await reload();
    // Back as it was, and not said to be sent: nobody knows that yet.
    expect(listed(), reply).toEqual(["Soup"]);
    expect(screen.getByDisplayValue("Jo")).toBeTruthy();
    send();
    await thanked();
    expect(stored(), reply).toMatchObject([{ recipe: { title: "Soup" }, photos: [PHOTO], note: "Every Sunday" }]);
    // Sent, so it doesn't come back to be sent again.
    await reload();
    expect(listed(), reply).toEqual([]);
    cleanup();
    server.stored.clear();
    server.submits = 0;
  }
});

it("brings back only what hasn't gone when several were being sent", async () => {
  await arrive();
  await add("Soup");
  await add("Stew");
  replyNext("ok", "hangs");
  send();
  await waitFor(() => expect(server.submits).toBe(2));
  await reload();
  expect(listed()).toEqual(["Stew"]);
  send();
  await thanked();
  expect(stored().map((s) => s.recipe.title)).toEqual(["Soup", "Stew"]);
});

it("brings back what they typed when the page reloads while it is being read", async () => {
  await arrive();
  read.mockImplementation(() => new Promise(() => {}));
  press("Type it out");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: "Gran's soup\nsalt and plenty of water" } });
  press("Add recipe");
  await waitFor(() => expect(read).toHaveBeenCalled());
  await reload();
  expect(listed()).toEqual(["Gran's soup"]);
  press(/^Gran's soup/);
  expect(screen.getByText("salt and plenty of water")).toBeTruthy();
});

it("keeps the recipe when its photo is too big to keep, and says the photo is missing", async () => {
  await arrive();
  await add("Rolls");
  await reload();
  // Kept whole: nothing to say.
  expect(screen.queryByRole("button", { name: "Type it in" })).toBeNull();
  press("Remove Rolls");

  read.mockImplementation(async () => ({
    recipes: [{ title: "Soup", ingredients: [{ raw: "salt" }], instructions: [] }],
    photos: [`data:image/jpeg;base64,${"x".repeat(6_000_000)}`],
  }));
  await add("Soup");
  await reload();
  expect(listed()).toEqual(["Soup"]);
  expect(screen.getByRole("status")).toBeTruthy();
});

it("says a recipe wasn't sent when the collection stops taking them mid-send, and keeps it", async () => {
  for (const state of ["closed", "paused", "full", "not_found"] satisfies Array<CollectionState | "not_found">) {
    await arrive();
    await add("Soup");
    server.state = state;
    send();
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: /^Send/ }), state).toBeNull();
    expect(stored(), state).toEqual([]);
    // Taking recipes again: theirs is still here to send.
    server.state = "open";
    await reload();
    expect(listed(), state).toEqual(["Soup"]);
    send();
    await thanked();
    expect(stored(), state).toHaveLength(1);
    cleanup();
    server.stored.clear();
  }
});

it("keeps what they typed when the collection stops taking recipes before it is read", async () => {
  await arrive();
  server.state = "closed";
  press("Type it out");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: "Gran's soup\nsalt and plenty of water" } });
  press("Add recipe");
  await waitFor(() => expect(document.querySelector("#collection-name")).toBeNull());
  server.state = "open";
  await reload();
  expect(listed()).toEqual(["Gran's soup"]);
});
