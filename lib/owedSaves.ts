import { localStore } from "@/lib/storage";

/**
 * Projects an account has been promised but doesn't hold yet: a signed-in
 * cook's first save of one began, and hasn't landed.
 *
 * Leaving the page files such a project on the device shelf, whose copies are
 * not listed anywhere (lib/localProjects, `listableLocalProjects`): most are
 * quick prints nobody asked to keep. This one was being kept, and the header
 * said so ("Finish saving to your account"), so Projects answering "No saved
 * projects yet" was a lost project as far as its cook could tell
 * (2026-12-30). Marked here, it is listed for that account, and opening it
 * saves it.
 *
 * Kept per account, so a shared browser never shows it to anyone else. A
 * release from before this existed ignores the key.
 */
const KEY = "recipeprinter:owed-saves:v1";
/** More than the shelf holds (`MAX_LOCAL_PROJECTS`) would point at nothing. */
const MAX_OWED = 40;

type Owed = Record<string, { uid: string; at: number }>;

function read(): Owed {
  const stored = localStore.getJson<Owed>(KEY);
  return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
}

/** A first save of `projectId` into `uid`'s account has begun. */
export function noteOwedSave(uid: string, projectId: string): void {
  const next = { ...read(), [projectId]: { uid, at: Date.now() } };
  const newest = Object.entries(next).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_OWED);
  localStore.setJson(KEY, Object.fromEntries(newest));
}

/** It landed, or the cook deleted it. */
export function clearOwedSave(projectId: string): void {
  const owed = read();
  if (!owed[projectId]) return;
  const { [projectId]: _landed, ...rest } = owed;
  localStore.setJson(KEY, rest);
}

/** Whether `projectId` is waiting to reach an account: `uid`'s, or anyone's. */
export function saveOwed(projectId: string | null | undefined, uid?: string): boolean {
  const entry = projectId ? read()[projectId] : undefined;
  return Boolean(entry && (uid === undefined || entry.uid === uid));
}

/** The account `projectId` is waiting to reach, or null. */
export function owedTo(projectId: string): string | null {
  return read()[projectId]?.uid ?? null;
}

/** Every project waiting to reach `uid`'s account. */
export function owedSaveIds(uid: string | null | undefined): Set<string> {
  if (!uid) return new Set();
  return new Set(Object.entries(read()).filter(([, entry]) => entry?.uid === uid).map(([id]) => id));
}
