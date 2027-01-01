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
vi.mock("@/lib/collectionRead", () => ({
  methodOf: () => "text",
  sendablePhoto: async () => [],
  readForCollection: calls.read,
  pickedPhoto: async () => "data:image/jpeg;base64,eA==",
  croppedPhoto: async (photo: string) => photo,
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
/** Presses somewhere else: the field loses focus on the way down. */
const clickOut = (field: HTMLElement) =>
  act(async () => {
    field.blur();
    fireEvent.pointerUp(window);
    await new Promise((resolve) => setTimeout(resolve));
  });
/** Types a recipe and waits for its card on the list. */
async function add(text: string) {
  press("Type it out");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: text } });
  press("Add recipe");
  expect(screen.queryByRole("dialog")).toBeNull();
  return within((await screen.findByText(text.split("\n")[0]!)).closest("li")!);
}

it("puts what was read straight on the list, and sends it with a photo and memory", async () => {
  page();
  calls.submit.mockResolvedValue({ status: "ok" });
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
  // Nothing to send yet.
  expect(screen.queryByRole("button", { name: /^Send/ })).toBeNull();
  press("Type it out");
  press("Add recipe");
  expect(await screen.findByRole("alert")).toBeTruthy();
  // Looking at RecipePrinter never takes them off a half-written page.
  expect(screen.getByRole("link", { name: /RecipePrinter/ }).getAttribute("target")).toBe("_blank");

  const soup = await add("Gran's soup\nsalt and plenty of water");
  // Its card says how much was read; the recipe itself is a press away.
  expect(soup.getByText(/1 ingredient/)).toBeTruthy();
  expect(screen.queryByText("salt")).toBeNull();
  fireEvent.click(soup.getByRole("button", { name: /1 ingredient/ }));
  expect(within(screen.getByRole("dialog")).getByText("salt")).toBeTruthy();
  press("Close");
  // Left empty, the note goes back to being a button; written in, it stays.
  fireEvent.click(soup.getByRole("button", { name: /memory/i }));
  await clickOut(soup.getByLabelText(/memory/i));
  fireEvent.click(soup.getByRole("button", { name: /memory/i }));
  fireEvent.change(soup.getByLabelText(/memory/i), { target: { value: "Every Sunday" } });
  await clickOut(soup.getByLabelText(/memory/i));
  expect(soup.getByLabelText(/memory/i)).toBeTruthy();
  // The app's own photo dialog, crop and all.
  fireEvent.click(soup.getByRole("button", { name: "Add photo" }));
  const picker = await screen.findByRole("dialog");
  fireEvent.change(picker.querySelector("input[type=file]")!, { target: { files: [new File(["x"], "soup.jpg", { type: "image/jpeg" })] } });
  fireEvent.click(await within(picker).findByRole("button", { name: "Done" }));
  await soup.findByRole("button", { name: "Remove recipe photo" });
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

it("opens a card to what was read, and corrects it there", async () => {
  page();
  calls.submit.mockResolvedValue({ status: "ok" });
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
  await add("Soup\nsalt and plenty of water");
  press("Add another recipe");
  await add("Stew\nsalt and plenty of water");
  const edit = (name: string) => {
    press(new RegExp(`^${name}.*ingredient`));
    expect(within(screen.getByRole("dialog")).queryByRole("textbox")).toBeNull();
    press("Edit recipe");
  };

  // Opened and closed again: nothing to lose, so nothing asked.
  edit("Stew");
  press("Close");
  expect(screen.queryByRole("dialog")).toBeNull();
  // Changes let go of don't reach the list; saved ones do, once it has a name.
  edit("Stew");
  fireEvent.change(screen.getByDisplayValue("Stew"), { target: { value: "Gone" } });
  press("Close");
  press("Discard changes");
  edit("Stew");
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

it("holds Send while one is being read, and opens one that couldn't be read to type in", async () => {
  page();
  calls.submit.mockResolvedValue({ status: "ok" });
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
  let finish = (_read: object) => {};
  calls.read.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  press("Type it out");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: "Grandmothers lovely soup" } });
  press("Add recipe");
  await waitFor(() => expect(calls.read).toHaveBeenCalled());
  press(/^Send/);
  expect(await screen.findByRole("alert")).toBeTruthy();
  await act(async () => finish({ recipes: [], photos: [] }));
  expect(screen.queryByRole("alert")).toBeNull();

  press(/^Send/);
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Ingredients"), { target: { value: "salt" } });
  press("Save changes");
  expect(calls.submit).not.toHaveBeenCalled();
  press(/^Send/);
  await waitFor(() => expect(titlesSent()).toEqual(["Grandmothers lovely soup"]));
});

it("leaves out a recipe taken off the list while it was still being read", async () => {
  page();
  let finish = (_read: object) => {};
  calls.read.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  press("Type it out");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: "Soup with plenty of water" } });
  press("Add recipe");
  await waitFor(() => expect(calls.read).toHaveBeenCalled());
  press("Remove");
  await act(async () => finish({ recipes: [{ title: "Soup", ingredients: [{ raw: "salt" }], instructions: [] }], photos: [] }));
  expect(screen.queryByRole("listitem")).toBeNull();
});
