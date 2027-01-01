// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { User } from "firebase/auth";

/*
 * Renaming the project in the /print top bar (Amelia, 2026-12-21): signed
 * out, the new name is kept and the cook is asked to sign in to save it, the
 * same ask as the save cloud's. Signed in, a rename only renames. And there is
 * always a name there to rename (2026-12-31).
 */

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
const meta = vi.hoisted(() => ({ projectTitle: "" as string | undefined, cookbookMode: true }));
const job = vi.hoisted(() => ({ items: [] as Array<{ addedAt: number; recipe?: { title: string } }> }));
vi.mock("@/app/print/state/stores", () => ({
  usePageDialogsStore: () => ({ cookPilotLoginReason: "default" }),
  useSaveStateStore: () => ({ saveStatus: null }),
  useBookIdentityStore: () => ({ lastSavedAt: null }),
  usePrintJobStore: () => ({ items: job.items }),
  useProjectMetaStore: () => ({
    meta: { projectTitle: meta.projectTitle, cookbookMode: meta.cookbookMode },
    setProjectTitle: (name: string | undefined) => {
      meta.projectTitle = name;
    },
  }),
}));

import { recipeCardsTitle } from "@/lib/project";
import { useHeaderControls } from "@/app/print/features/header/useHeaderControls";

function Header({ user, save, saved = Boolean(user), phone = false }: { user: User | null; save: () => Promise<void>; saved?: boolean; phone?: boolean }) {
  const controls = useHeaderControls({
    cookbookMode: meta.cookbookMode,
    handleRetrySave: () => {},
    savedToProfile: saved,
    cookPilotUser: user,
    handleSaveProject: save,
    recipeCount: 1,
    makeCookbookOffered: false,
    openPrintAsCards: () => {},
    openMakeCookbook: () => {},
    editHistory: { undo: () => false, redo: () => false, canUndo: false, canRedo: false },
    currentPlan: "free",
    place: { kind: "cards" },
    saleLive: false,
    openProUpgradeDialog: () => {},
  } as Parameters<typeof useHeaderControls>[0]);
  return <>{phone ? controls.renderPhoneSaveControl(false) : controls.renderProjectCenter()}</>;
}

afterEach(() => {
  cleanup();
  meta.projectTitle = "";
  meta.cookbookMode = true;
  job.items = [];
});

describe("the project's name on /print", () => {
  // The save cloud sat alone in the middle, signed in and not saved yet.
  test("always shows, computer or phone, cards or cookbook, signed in or out, saved or not", () => {
    for (const cookbookMode of [true, false]) {
      for (const [user, saved] of [[null, false], [{ uid: "cook" } as User, false], [{ uid: "cook" } as User, true]] as const) {
        for (const phone of [false, true]) {
          meta.cookbookMode = cookbookMode;
          render(<Header user={user} saved={saved} phone={phone} save={async () => {}} />);
          if (phone) fireEvent.click(screen.getByRole("button", { name: "More" }));
          expect(screen.getByTitle("Rename").textContent?.trim(), `phone ${phone}, cookbook ${cookbookMode}, signed in ${Boolean(user)}, saved ${saved}`).toBeTruthy();
          cleanup();
        }
      }
    }
  });
});

describe("renaming the project in the top bar", () => {
  test("signed out asks to sign in to save; signed in only renames", () => {
    for (const user of [null, { uid: "cook" } as User]) {
      meta.projectTitle = user ? "Family Book" : undefined;
      const save = vi.fn(async () => {});
      render(<Header user={user} save={save} />);
      fireEvent.click(screen.getByRole("button", { name: user ? /Family Book/ : /Untitled/ }));
      const field = screen.getByRole("textbox", { name: "Project name" });
      fireEvent.change(field, { target: { value: "Grandma's Recipes" } });
      fireEvent.blur(field);

      expect(meta.projectTitle).toBe("Grandma's Recipes");
      expect(save).toHaveBeenCalledTimes(user ? 0 : 1);
      cleanup();
    }
  });
});

describe("recipe cards' name (Amelia, 2027-01-01)", () => {
  const pie = { addedAt: Date.UTC(2027, 4, 20, 12), recipe: { title: "Pie" } };

  test("is never blank: signed in or out, saved or not, with no recipe, one or two", () => {
    meta.cookbookMode = false;
    for (const user of [null, { uid: "cook" } as User])
      for (const saved of user ? [false, true] : [false])
        for (const items of [[], [pie], [pie, pie]]) {
          meta.projectTitle = undefined;
          job.items = items;
          render(<Header user={user} save={async () => {}} saved={saved} />);
          const day = recipeCardsTitle(items[0]?.addedAt ?? Date.now());
          expect(screen.getByRole("button", { name: `${day}, rename` })).toBeTruthy();
          cleanup();
        }
  });

  test("renamed before it's saved, it saves; emptied, it goes back to the day", () => {
    meta.cookbookMode = false;
    meta.projectTitle = undefined;
    job.items = [pie];
    const save = vi.fn(async () => {});
    const typeName = (value: string) => {
      const view = render(<Header user={{ uid: "cook" } as User} save={save} saved={false} />);
      fireEvent.click(screen.getByRole("button", { name: /, rename$/ }));
      const field = screen.getByRole("textbox", { name: "Project name" });
      fireEvent.change(field, { target: { value } });
      fireEvent.blur(field);
      view.unmount();
    };
    typeName("Pie night");
    expect(meta.projectTitle).toBe("Pie night");
    expect(save).toHaveBeenCalledTimes(1);
    typeName("  ");
    expect(meta.projectTitle).toBeUndefined();
  });
});
