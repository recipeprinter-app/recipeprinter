// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProjectContents } from "@/components/projects/ProjectContents";
import { ProjectTile } from "@/components/projects/ProjectTile";
import { summarizePrintProject } from "@/lib/printProjects";
import type { PrintProject, PrintProjectSummary } from "@/types/recipe";

vi.mock("@/app/print/print.css", () => ({}));

const project = (more: object = {}): PrintProjectSummary =>
  summarizePrintProject({
    id: "book", kind: "cookbook", title: "Family book", createdAt: 1, updatedAt: 1,
    cover: { title: "Nana’s Table", template: "garden", imageUrl: "https://example.com/cover.jpg" },
    settings: { cardSize: "letter", template: "garden", cookbookMode: true },
    sections: [{ id: "s", items: [{ id: "a", status: "ready", recipe: { title: "Pie", image: "https://example.com/pie.jpg", ingredients: [], instructions: [] } }] }],
    ...more,
  } as unknown as PrintProject);
/** Photos, without the theme's own drawings. */
const sources = () => [...document.querySelectorAll("img")].map((image) => image.getAttribute("src")!).filter((src) => !src.startsWith("/"));
const show = (of: PrintProjectSummary) => render(<ProjectTile project={of} href="/print" />);

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(160);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("draws a cookbook's own cover, from what a list of projects already holds", async () => {
  show(project());
  await screen.findByText("Nana’s Table", undefined, { timeout: 10_000 });
  expect(sources()).toEqual(["https://example.com/cover.jpg"]);
  // A picture: the book's name is the tile's only link and heading.
  expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual(["Family book"]);
});

it("leaves out a cover photo that only ever lived in another page", async () => {
  show(project({ cover: { title: "Nana’s Table", template: "garden", imageUrl: "blob:gone" } }));
  await screen.findByText("Nana’s Table", undefined, { timeout: 10_000 });
  expect(sources()).toEqual([]);
});

it.each([
  ["recipe cards", { kind: "printProject" }],
  ["a cookbook with no cover", { cover: undefined }],
  ["a cookbook whose cover image is gone", { cover: { title: "", template: "garden", pageType: "image", pageImageUrl: "blob:gone" } }],
  ["a cover that can't be drawn", { cover: { title: { broken: true }, template: "garden" } }],
])("shows photos for %s", async (_case, more) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  show(project(more));
  await waitFor(() => expect(sources()).toEqual(["https://example.com/pie.jpg"]), { timeout: 10_000 });
});

const settings = (more: object) => ({ cardSize: "letter", template: "document", showPhoto: true, showSourceUrl: true, doubleSided: false, ...more });
const pie = (image?: string) => [{ id: "s", items: [{ id: "a", status: "ready", recipe: { title: "Nana’s Pie", image, ingredients: [{ raw: "1 cup flour" }], instructions: [{ step: 1, text: "Mix." }] } }] }];
it.each([
  ["full pages with no photo", { kind: "printProject", settings: settings({}), sections: pie() }],
  ["small cards with no photo", { kind: "printProject", settings: settings({ cardSize: "card-6x4" }), sections: pie() }],
  ["cards whose photo is gone", { kind: "printProject", settings: settings({}), sections: pie("blob:gone") }],
  ["a cookbook with no cover", { cover: undefined, settings: settings({ cookbookMode: true }), sections: pie("https://example.com/pie.jpg") }],
])("shows the first recipe as it prints for %s", async (_case, more) => {
  const full = { id: "book", kind: "cookbook", title: "Family book", createdAt: 1, updatedAt: 1, ...more } as unknown as PrintProject;
  render(
    <ProjectContents.Provider value={async () => full}>
      <ProjectTile project={summarizePrintProject(full)} href="/print" />
    </ProjectContents.Provider>,
  );
  await screen.findByText("Nana’s Pie", undefined, { timeout: 10_000 });
  expect(document.body.textContent).toContain("1 cup flour");
  expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual(["Family book"]);
});

it("reads no project that has a photo or a cover to show", async () => {
  const read = vi.fn(() => null);
  render(
    <ProjectContents.Provider value={read}>
      <ProjectTile project={project({ kind: "printProject" })} href="/print" />
      <ProjectTile project={project()} href="/print" />
    </ProjectContents.Provider>,
  );
  await screen.findByText("Nana’s Table", undefined, { timeout: 10_000 });
  expect(read).not.toHaveBeenCalled();
});
