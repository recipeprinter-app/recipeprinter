"use client";

import { owedSaveIds } from "@/lib/owedSaves";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { loadLocalProjects } from "@/lib/localProjects";
import { loadPrintProjectSummaries, summarizePrintProject } from "@/lib/printProjects";
import { libraryProjects } from "@/lib/projectLibrary";
import type { PrintProjectSummary } from "@/types/recipe";

/**
 * The signed-in cook's cookbooks, newest first: the ones Projects lists.
 * Empty when nobody is signed in. Rejects when they couldn't be read.
 *
 * Always imported dynamically: it pulls Firebase, which the homepage never
 * loads for a visitor who hasn't signed in (components/PrinterWorkspace).
 */
export async function loadMyCookbooks(): Promise<PrintProjectSummary[]> {
  const auth = getFirebaseAuth();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return [];
  const accountProjects = await loadPrintProjectSummaries(user.uid);
  return libraryProjects({
    accountProjects,
    localProjects: loadLocalProjects(user.uid).map(summarizePrintProject),
    owedIds: owedSaveIds(user.uid),
  }).filter((project) => project.kind !== "printProject");
}
