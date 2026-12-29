// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { ContributorFlow } from "@/app/c/ContributorFlow";
import { setPaprikaLibrary } from "@/lib/paprikaLibrary";
import { rememberRecipeAppsSource } from "@/lib/recipeAppsSource";

const calls = vi.hoisted(() => ({ submit: vi.fn(), key: 0 }));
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
  readForCollection: async ({ text }: { text: string }) => ({
    recipes: [{ title: text.split("\n")[0], ingredients: [{ raw: "salt" }], instructions: [] }],
    photos: [],
  }),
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

it("adds a recipe typed but not added when Send is pressed, to check before it goes", async () => {
  render(
    <ContributorFlow
      token="t"
      link={{ collectionId: "c", title: "Book", message: "", ownerName: "Amelia", coverUrl: null, status: "open" }}
    />,
  );
  const send = () => fireEvent.click(screen.getByRole("button", { name: /^Send/ }));
  calls.submit.mockResolvedValue({ status: "ok" });
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
  fireEvent.click(screen.getByRole("button", { name: "Type it out" }));
  send();
  expect(await screen.findByRole("alert")).toBeTruthy();
  // No recipe yet, so nothing for a memory to belong to.
  expect(screen.queryByLabelText(/memory/i)).toBeNull();
  // Looking at RecipePrinter never takes them off a half-written page.
  expect(screen.getByRole("link", { name: /RecipePrinter/ }).getAttribute("target")).toBe("_blank");
  fireEvent.change(document.querySelector("#rp-text")!, { target: { value: "Gran's soup\nsalt and plenty of water" } });
  send();
  await screen.findByDisplayValue("Gran's soup");
  expect(calls.submit).not.toHaveBeenCalled();
  // One recipe is part of the form: nothing to open or close.
  expect(screen.queryByRole("listitem")).toBeNull();
  expect(document.querySelector("[aria-expanded]")).toBeNull();
  // Its memory is the recipe's own, and sent with it.
  fireEvent.change(screen.getByLabelText(/memory/i), { target: { value: "Every Sunday" } });
  // So is a picture of the dish.
  fireEvent.change(screen.getByLabelText("Photo of the dish"), { target: { files: [new File(["x"], "soup.jpg", { type: "image/jpeg" })] } });
  await screen.findByRole("button", { name: "Remove photo" });
  send();
  await waitFor(() => expect(titlesSent()).toEqual(["Gran's soup"]));
  expect(calls.submit.mock.calls[0]![0].photos).toEqual(["data:image/jpeg;base64,eA=="]);
  expect(calls.submit.mock.calls[0]![0].note).toBe("Every Sunday");
  // The next one starts from an empty form that still knows their name.
  fireEvent.click(await screen.findByRole("button", { name: /^Send another/ }));
  expect(document.querySelector<HTMLInputElement>("#collection-name")!.value).toBe("Jo");
  expect(screen.queryByLabelText("Ingredients")).toBeNull();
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

it("adds more recipes through the dialog, each to edit or take out before they all go", async () => {
  render(
    <ContributorFlow
      token="t"
      link={{ collectionId: "c", title: "Book", message: "", ownerName: "Amelia", coverUrl: null, status: "open" }}
    />,
  );
  calls.submit.mockResolvedValue({ status: "ok" });
  const type = (text: string) => {
    fireEvent.change(document.querySelector("#rp-text")!, { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Add recipe" }));
  };
  const another = async (text: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Add another recipe" }));
    await screen.findByRole("dialog");
    type(text);
    // What was read is there to check before it joins the list.
    await screen.findByDisplayValue(text.split("\n")[0]!);
  };
  fireEvent.change(document.querySelector("#collection-name")!, { target: { value: "Jo" } });
  fireEvent.click(screen.getByRole("button", { name: "Type it out" }));
  type("Soup\nsalt and plenty of water");
  await screen.findByDisplayValue("Soup");

  await another("Stew\nsalt and plenty of water");
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await another("Bread\nflour and plenty of water");
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(3);

  fireEvent.click(screen.getByRole("button", { name: "Remove Bread" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit Stew" }));
  // Left with no name, Send opens it again to say so.
  fireEvent.change(await screen.findByDisplayValue("Stew"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  const send = () => fireEvent.click(screen.getByRole("button", { name: /^Send/ }));
  send();
  const dialog = await screen.findByRole("dialog");
  expect(dialog.querySelector('[role="alert"]')).toBeTruthy();
  expect(calls.submit).not.toHaveBeenCalled();
  fireEvent.change(dialog.querySelector("input:not([type=file])")!, { target: { value: "Beef stew" } });
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  send();
  await waitFor(() => expect(titlesSent()).toEqual(["Soup", "Beef stew"]));
});
