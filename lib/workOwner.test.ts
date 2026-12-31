// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { adoptAnonymousProject } from "@/lib/anonymousProjectAdoption";
import { fileProjectLocally, loadLocalProject, pruneLocalProjects } from "@/lib/localProjects";
import { recoverWorkingDraft, saveWorkingDraft } from "@/lib/workingDraft";
import { noteSignedIn, noteSignedOut } from "@/lib/signedOutAccounts";
import { claimWorkingCopy, mustClose, workingCopyOwner } from "@/lib/workOwner";
import type { ProjectMeta } from "@/lib/project";
import type { PrintProject, QueueItem } from "@/types/recipe";

const item = { id: "r1", method: "text", source: "Pasted text", status: "ready", title: "Soup", addedAt: 1, recipe: { title: "Soup", ingredients: [{ raw: "1 onion" }], instructions: [{ step: 1, text: "Boil." }] } } as unknown as QueueItem;
const meta = { projectId: "p1", sections: [] } as unknown as ProjectMeta;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it("work begun signed out is anyone's to keep; an account's is only its own, and every reader agrees", async () => {
  fileProjectLocally([item], meta);
  for (const uid of [null, "alice", "bob"]) expect(loadLocalProject("p1", uid), String(uid)).not.toBeNull();

  claimWorkingCopy("p1", "alice");
  fileProjectLocally([item], meta);
  expect(loadLocalProject("p1", "alice")).not.toBeNull();
  for (const uid of [null, "bob"]) expect(loadLocalProject("p1", uid), String(uid)).toBeNull();
  // Another account's list, holding the same id, clears nothing of hers.
  pruneLocalProjects([{ id: "p1", revision: 9 }], "bob");
  expect(loadLocalProject("p1", "alice")).not.toBeNull();
  // The last door: a save into the wrong account is refused before it writes.
  await expect(adoptAnonymousProject("bob", { id: "p1", sections: [] } as unknown as PrintProject)).rejects.toMatchObject({ code: "other_account" });
});

it("the same recipes under another account never file over the first one's copy", () => {
  claimWorkingCopy("p1", "alice");
  fileProjectLocally([item], meta);
  claimWorkingCopy("p2", "bob");
  expect(fileProjectLocally([item], { ...meta, projectId: "p2" })).toBe("p2");
  expect(loadLocalProject("p1", "alice")).not.toBeNull();
});

it("a new tab gets the owner back with the work; a draft from before owners existed has none", () => {
  for (const owned of [true, false]) {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem("recipeprinter:queue:v1", JSON.stringify([item]));
    sessionStorage.setItem("recipeprinter:project-meta:v1", JSON.stringify(meta));
    if (owned) claimWorkingCopy("p1", "alice");
    else saveWorkingDraft();
    sessionStorage.clear();
    recoverWorkingDraft();
    expect(sessionStorage.getItem("recipeprinter:queue:v1")).toContain("Soup");
    expect(workingCopyOwner("p1")).toBe(owned ? "alice" : null);
  }
});

it("closes for another account or a pressed Sign out, not for a session that ended by itself", () => {
  expect(mustClose(null, "bob")).toBe(false);
  expect(mustClose("alice", "alice")).toBe(false);
  expect(mustClose("alice", "bob")).toBe(true);
  expect(mustClose("alice", null)).toBe(false);
  noteSignedOut("alice");
  expect(mustClose("alice", null)).toBe(true);
  noteSignedIn("alice");
  expect(mustClose("alice", null)).toBe(false);
});
