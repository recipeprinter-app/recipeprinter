// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { ContributorFlow } from "@/app/c/ContributorFlow";
import { setPaprikaLibrary } from "@/lib/paprikaLibrary";
import { rememberRecipeAppsSource } from "@/lib/recipeAppsSource";

const calls = vi.hoisted(() => ({ submit: vi.fn(), read: vi.fn(), key: 0 }));
vi.mock("@/components/CookPilotAuth", () => ({ useCookPilotAuth: () => ({ user: null, ready: true }) }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), truncateReason: String }));
vi.mock("@/lib/collectionReferral", () => ({ rememberReferringCollection: vi.fn() }));
vi.mock("@/lib/collections", () => ({
  collectionStatusFor: async () => "open",
  newCollectionKey: () => `key-${calls.key++}`,
  reserveCollectionRead: async () => "ok",
  submitToCollection: calls.submit,
}));
vi.mock("@/lib/imageImport", async (original) => ({
  ...(await original<object>()),
  prepareImageDataUrls: async () => ["data:image/jpeg;base64,eA=="],
}));
vi.mock("@/lib/collectionRead", () => ({
  methodOf: () => "text",
  sendablePhoto: async () => [],
  readForCollection: calls.read,
}));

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
  calls.submit.mockReset();
  calls.read.mockReset().mockImplementation(async ({ text }: { text: string }) => ({
    recipes: [{ title: text.split("\n")[0], ingredients: [{ raw: "salt" }], instructions: [] }],
    photos: [],
  }));
  // A Paprika export already open, bigger than one send.
  setPaprikaLibrary({
    fileName: "export.paprikarecipes",
    skipped: 0,
    entries: Array.from({ length: 12 }, (_, i) => ({
      id: `p${i}`,
      queueId: `paprika:p${i}`,
      recipe: { title: `Dish ${i}`, ingredients: [{ raw: "salt" }], instructions: [] },
    })),
  });
  rememberRecipeAppsSource("paprika");
});
afterEach(cleanup);

const titlesSent = () => calls.submit.mock.calls.map(([input]) => input.recipe.title);

const page = () =>
  render(
    <ContributorFlow
      token="t"
      link={{ collectionId: "c", title: "Book", message: "", ownerName: "Amelia", coverUrl: null, status: "open" }}
    />,
  );
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
/** Types a recipe and waits for it to open in the dialog, to be checked. */
async function read(text: string) {
  press("Type it out");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: text } });
  press("Continue");
  const dialog = await screen.findByRole("dialog");
  await within(dialog).findByDisplayValue(text.split("\n")[0]!);
  return within(dialog);
}

it("opens what was read to be checked, and sends it with its photo and memory once added", async () => {
  page();
  calls.submit.mockResolvedValue({ status: "ok" });
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
  press("Type it out");
  press("Continue");
  expect(await screen.findByRole("alert")).toBeTruthy();
  // Looking at RecipePrinter never takes them off a half-written page.
  expect(screen.getByRole("link", { name: /RecipePrinter/ }).getAttribute("target")).toBe("_blank");

  const dialog = await read("Gran's soup\nsalt and plenty of water");
  // Not on the list until they add it, so nothing to send yet.
  expect(screen.queryByRole("button", { name: /^Send/ })).toBeNull();
  fireEvent.change(dialog.getByLabelText(/memory/i), { target: { value: "Every Sunday" } });
  fireEvent.change(dialog.getByLabelText("Photo of the dish"), { target: { files: [new File(["x"], "soup.jpg", { type: "image/jpeg" })] } });
  await dialog.findByRole("button", { name: "Remove photo" });
  press("Add recipe");
  expect(screen.queryByRole("dialog")).toBeNull();
  press(/^Send/);
  await waitFor(() => expect(titlesSent()).toEqual(["Gran's soup"]));
  expect(calls.submit.mock.calls[0]![0].photos).toEqual(["data:image/jpeg;base64,eA=="]);
  expect(calls.submit.mock.calls[0]![0].note).toBe("Every Sunday");
  // The next one starts from an empty form that still knows their name.
  fireEvent.click(await screen.findByRole("button", { name: /^Send another/ }));
  expect(document.querySelector<HTMLInputElement>("#collection-name")!.value).toBe("Jo");
  expect(screen.queryByRole("listitem")).toBeNull();
});

it("sends up to 10 Paprika recipes with no account, and resends only what didn't arrive", { timeout: 30_000 }, async () => {
  render(
    <ContributorFlow
      token="t"
      link={{ collectionId: "c", title: "Book", message: "", ownerName: "Amelia", coverUrl: null, status: "open" }}
    />,
  );
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
  fireEvent.click(screen.getByRole("button", { name: /Paprika/ }));
  await screen.findByText("Dish 0", {}, { timeout: 15_000 });
  // One app, and no plan to sell.
  expect(screen.queryByText("CookPilot")).toBeNull();

  for (let i = 0; i < 11; i += 1) fireEvent.click(screen.getByText(`Dish ${i}`));
  expect(document.querySelector('[data-error="commit-note"]')).toBeTruthy();
  fireEvent.click(document.querySelector(".import-source-commit button")!);
  await waitFor(() => expect(screen.getAllByRole("button", { name: /^Remove Dish/ })).toHaveLength(10));

  // The third send fails: two are in, eight stay to be sent again.
  calls.submit.mockImplementation(async () => (calls.submit.mock.calls.length === 3 ? { status: "unavailable" } : { status: "ok" }));
  fireEvent.click(screen.getByRole("button", { name: /^Send/ }));
  await waitFor(() => expect(screen.getAllByRole("button", { name: /^Remove Dish/ })).toHaveLength(8));
  const failedKey = calls.submit.mock.calls[2]![0].submissionKey;
  // One already on the list can't be picked again.
  fireEvent.click(screen.getByRole("button", { name: "Add another recipe" }));
  const picker = within(await screen.findByRole("dialog"));
  expect((await picker.findByText("Dish 5")).closest("button")!.disabled).toBe(true);
  expect(picker.getByText("Dish 11").closest("button")!.disabled).toBe(false);
  fireEvent.click(picker.getByRole("button", { name: "Close" }));

  fireEvent.click(screen.getByRole("button", { name: /^Send/ }));
  await waitFor(() => expect(calls.submit).toHaveBeenCalledTimes(11));
  expect(calls.submit.mock.calls[3]![0]).toMatchObject({ submissionKey: failedKey, contributorName: "Jo", method: "paprika" });
  expect(new Set(titlesSent()).size).toBe(10);
  // The thank-you counts all ten, from both tries.
  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(10));
});

it("adds several, edits one in the same dialog, and asks before losing anything", async () => {
  page();
  calls.submit.mockResolvedValue({ status: "ok" });
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
  await read("Soup\nsalt and plenty of water");
  press("Add recipe");
  press("Add another recipe");
  await read("Stew\nsalt and plenty of water");
  press("Add recipe");
  expect(screen.getAllByRole("listitem")).toHaveLength(2);

  // Closed without adding: asked first, then left out.
  press("Add another recipe");
  const bread = await read("Bread\nflour and plenty of water");
  fireEvent.click(bread.getByRole("button", { name: "Close" }));
  press("Keep editing");
  expect(screen.getByDisplayValue("Bread")).toBeTruthy();
  fireEvent.click(bread.getByRole("button", { name: "Close" }));
  press("Leave it out");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);

  // Opened and closed again: nothing to lose, so nothing asked.
  press("Edit Stew");
  press("Close");
  expect(screen.queryByRole("dialog")).toBeNull();
  // Changes let go of don't reach the list; saved ones do, once it has a name.
  press("Edit Stew");
  fireEvent.change(screen.getByDisplayValue("Stew"), { target: { value: "Gone" } });
  press("Close");
  press("Discard changes");
  press("Edit Stew");
  const name = screen.getByDisplayValue("Stew");
  fireEvent.change(name, { target: { value: "" } });
  press("Save changes");
  expect(within(screen.getByRole("dialog")).getByRole("alert")).toBeTruthy();
  fireEvent.change(name, { target: { value: "Beef stew" } });
  press("Save changes");
  press("Remove Soup");
  press(/^Send/);
  await waitFor(() => expect(titlesSent()).toEqual(["Beef stew"]));
});

it("leaves out a recipe closed while it was still being read", async () => {
  page();
  let finish = (_read: object) => {};
  calls.read.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  press("Type it out");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: "Soup with plenty of water" } });
  press("Continue");
  await waitFor(() => expect(calls.read).toHaveBeenCalled());
  press("Close");
  await act(async () => finish({ recipes: [{ title: "Soup", ingredients: [{ raw: "salt" }], instructions: [] }], photos: [] }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("listitem")).toBeNull();
});
