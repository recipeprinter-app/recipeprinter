"use client";

import { collectRecipesLive } from "@/lib/collectRecipesLive";
import { deleteCollectionForProject } from "@/lib/collections";
import { loadWaitingCounts } from "@/lib/waitingSubmissions";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CreateProject } from "@/components/projects/CreateProject";
import { EmptyState } from "@/components/EmptyState";
import { MoreActions, RecipeLibrary } from "@/components/projects/RecipeLibrary";
import { ProjectTile, TileFacts } from "@/components/projects/ProjectTile";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CollectNewRecipesBadge } from "@/components/import/CollectRecipes";
import { SegmentedControl } from "@/components/Controls";
import { SearchField } from "@/components/SearchField";
import { MenuChoiceButton } from "@/components/MenuChoiceButton";
import {
  buildLibraryRows,
  visibleLibraryRows,
  copiesOfLibraryRows,
  removeLibraryRows,
  loadLibrary,
  type LibraryRecipeDoc,
  type LibraryRow,
} from "@/lib/recipeLibrary";
import { stashPendingImport } from "@/lib/pendingImport";
import { clearOwedSave, owedSaveIds } from "@/lib/owedSaves";
import { CookPilotLoginDialog, useCookPilotAuth } from "@/components/CookPilotAuth";
import { useProjectMeta } from "@/lib/project";
import { useQueue } from "@/lib/queue";
import { forgetLocally, useLocalHistory, type LocalHistoryEntry } from "@/lib/localRecipeHistory";
import { startInPlaceOfWorkingProject } from "@/lib/releaseWorkingProject";
import { useRouter } from "next/navigation";
import { BookIcon, CheckIcon, CopyIcon, FilterIcon, ICON_SIZE, PencilIcon, PlusIcon, SortIcon, SpinnerIcon, TrashIcon } from "@/components/icons";
import {
  deletePrintProject,
  duplicatePrintProject,
  loadPrintProjectSummaries,
  renamePrintProject,
  summarizePrintProject,
  warmSavedProjectsRead,
} from "@/lib/printProjects";
import { readCookPilotWasSignedIn } from "@/lib/cookPilotSession";
import { followRenamedRevision } from "@/lib/workingBase";
import { loadOnDemand } from "@/lib/loadOnDemand";
import { forgetProjectId } from "@/lib/projectIdentity";
import { track } from "@/lib/analytics";
import { changeRecipeTipHistory, recordReplaceEntry } from "@/lib/replaceIntent";
import { isCookbookProjectUnlocked, loadCookbookProjectUnlocks } from "@/lib/cookbookUnlocks";
import {
  deleteLocalProject,
  loadLocalProjects,
  pruneLocalProjects,
  renameLocalProject,
} from "@/lib/localProjects";
import { libraryProjects, projectDeletable, projectListTitle } from "@/lib/projectLibrary";
import { isSinglePrint, PROJECT_TYPE_NAMES, projectType, shelve, viewFrom, type LibraryView, type ProjectType, type StartTarget } from "@/lib/myRecipes";
import type { PrintProject, PrintProjectSummary } from "@/types/recipe";

const RenameProjectDialog = loadOnDemand(() => import("@/components/RenameProjectDialog").then((m) => m.RenameProjectDialog));

type ProjectFilter = "all" | ProjectType | "single";
type ProjectSort = "updated" | "oldest" | "az";

/** Projects over the recipes on All. Fewer where the row is narrower (`.project-tiles--top`). */
const TOP_PROJECTS = 4;

/** The size a new project opens at (lib/arrival.ts). */
const OPENS_AS = { cookbook: undefined, cards: "card", pages: "pages" } as const;
const NO_PROJECTS: PrintProjectSummary[] = [];
/** Why a new project didn't start: the open one couldn't be set aside yet. */
const OPEN_PROJECT_STILL_SAVING = "Your open project is still saving. Try again in a moment.";

/** "Create a cookbook" on the home page: Recipes opens with every one ticked. */
function askedForAll(): boolean {
  return new URLSearchParams(window.location.search).get("choose") === "all";
}

export default function ProjectsPage() {
  const { user, ready } = useCookPilotAuth();
  const router = useRouter();
  const { meta, hydrated: metaHydrated, startNewProject, setProjectTitle } = useProjectMeta();
  const { items, hydrated: queueHydrated, clear: clearQueue } = useQueue();

  /**
   * The missing entry point. Until now the only way into a cookbook was the
   * mode switch on the print page, and once you had one it returned you to that
   * same book — so a customer who wanted a SECOND cookbook had no way to make
   * one, and no way to buy one. Every book is its own project and its own
   * purchase, so "new" has to mean a new project id.
   *
   * Starts from nothing. The recipe queue is a separate store from the project
   * identity, so minting a new id alone left every recipe the device was last
   * holding sitting in the "new" project: a 70-recipe cookbook became 70 recipe
   * cards, and a second saved copy of the book once autosave ran. The open
   * project is filed to the on-device shelf first, so it stays in the library
   * under its own id and its own purchase (see `releaseWorkingProject`). If the
   * shelf cannot be written to and the account doesn't hold the book as it is,
   * nothing starts and the page says so: the queue is left alone rather than
   * lose the book, and a new id over it would save it a second time.
   *
   * Otherwise always opens the workspace, empty-handed or not.
   *
   * It used to send a cook with no recipes to the importer at `/` instead, with
   * `cookbookIntent` carrying the choice across that detour. The detour never
   * completed: `/` is the front door, and mounting it FILES and releases the
   * open project (see the effect in components/PrinterWorkspace.tsx) by calling
   * `startNewProject()` with no options — which mints another id and wipes the
   * intent it was supposed to be carrying. So "New cookbook" with an empty
   * queue dropped you on an unchanged homepage, said nothing about a cookbook,
   * and landed you in RECIPE CARDS once you'd imported something.
   *
   * Rather than teach the front door to hold this one piece of state — the one
   * thing it is designed not to do — there is nothing to carry: the book is
   * made where books are made. `/print` holds an empty project on purpose, so a
   * brand-new cookbook opens on its own cover with "Add recipes" in the rail,
   * which is a truer answer to "new cookbook" than an importer is.
   */
  function startNew(type: ProjectType) {
    const cookbook = type === "cookbook";
    // Both stores must have read the device before they are filed or emptied;
    // until then `meta` is the blank default and would file the book as one.
    if (!queueHydrated || !metaHydrated) return;
    // Only once the open book is out of the queue: a new id over its recipes
    // saved it again as a second book (lib/releaseWorkingProject).
    if (!startInPlaceOfWorkingProject(items, meta, clearQueue, () => startNewProject({ cookbook }))) {
      setNotice(OPEN_PROJECT_STILL_SAVING);
      return;
    }
    // A cookbook is known by the intent just stamped on it. Cards and pages
    // open at their own size, which only the handoff carries.
    const ready = cookbook ? Promise.resolve(true) : stashPendingImport({ kind: "empty", opensAs: OPENS_AS[type] });
    void ready.then(() => router.push("/print"));
  }
  const [accountProjects, setAccountProjects] = useState<PrintProjectSummary[]>([]);
  /**
   * Books filed on this device (lib/localProjects) — everything the workspace
   * released without an account behind it. Still written, still read; what
   * changed is that almost none of it is SHOWN. See `projects` below.
   */
  const [localProjects, setLocalProjects] = useState<PrintProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Something pressed here that couldn't be done, said over the projects. */
  const [notice, setNotice] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PrintProjectSummary | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingRename, setPendingRename] = useState<PrintProjectSummary | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [purchasedIds, setPurchasedIds] = useState<Set<string>>(() => new Set());
  /** Unlocked by a partnership, not bought: no "Purchased", and deletable. */
  const [partnerIds, setPartnerIds] = useState<Set<string>>(() => new Set());
  // Whether a new cookbook says Studio's price. Loaded only when
  // signed in, and the same answer the cookbook price boxes use.
  const [ownsStudio, setOwnsStudio] = useState<boolean | null>(null);
  useEffect(() => {
    if (!user) {
      setOwnsStudio(false);
      return;
    }
    let cancelled = false;
    setOwnsStudio(null);
    void import("@/lib/cookbookDiscountCheck")
      .then(({ checkOwnsStudio }) => checkOwnsStudio())
      .catch(() => false)
      .then((owns) => {
        if (!cancelled) setOwnsStudio(owns);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);
  /** Recipes people sent, waiting in each cookbook (Collect recipes). Read on
      its own: the list never waits for it, or fails with it. */
  const [waiting, setWaiting] = useState<{ uid: string; counts: Map<string, number> } | null>(null);
  const waitingUid = collectRecipesLive() ? user?.uid : undefined;
  useEffect(() => {
    if (!waitingUid) return;
    let cancelled = false;
    loadWaitingCounts(waitingUid).then(
      (counts) => {
        if (!cancelled) setWaiting({ uid: waitingUid, counts });
      },
      (error) => console.warn("RecipePrinter: could not count collected recipes", error),
    );
    return () => {
      cancelled = true;
    };
  }, [waitingUid]);
  const waitingIn = (projectId: string) =>
    waiting && waiting.uid === waitingUid ? (waiting.counts.get(projectId) ?? 0) : 0;
  const [view, setView] = useState<LibraryView>("all");
  const [chooseAll, setChooseAll] = useState(false);
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>("all");
  const [projectSort, setProjectSort] = useState<ProjectSort>("updated");
  /** The kept recipes and every saved project in full, read behind the page. */
  const [library, setLibrary] = useState<{
    docs: Array<LibraryRecipeDoc & { id: string }>;
    projects: PrintProject[];
  } | null>(null);
  const [libraryLoading, setLibraryLoading] = useState(false);
  /** Every project in it has been read (or couldn't be). */
  const [librarySettled, setLibrarySettled] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  /** Deletes made on this page, for a load still under way to keep applying. */
  const libraryEditsRef = useRef<{ gone: Set<string>; hidden: Array<LibraryRecipeDoc & { id: string }> }>({
    gone: new Set(),
    hidden: [],
  });

  useEffect(() => {
    setView(viewFrom(window.location.search));
    setChooseAll(askedForAll());
  }, []);

  /** The address keeps the view, so Back from a project returns to it. */
  function chooseView(next: LibraryView) {
    setView(next);
    setChooseAll(false);
    window.history.replaceState(window.history.state, "", next === "all" ? "/projects" : `/projects?view=${next}`);
  }

  // Whoever is signed in, and nobody before them: signing out, or in as someone
  // else, on this page starts its lists again.
  useEffect(() => {
    setAccountProjects([]);
    setPurchasedIds(new Set());
    setPartnerIds(new Set());
    setLibrary(null);
    setLibrarySettled(false);
    setNotice(null);
    setLocalProjects(loadLocalProjects(user?.uid ?? null).map(summarizePrintProject));
  }, [user?.uid]);

  const localOnlyIds = useMemo(() => {
    const inAccount = new Set(accountProjects.map((project) => project.id));
    return new Set(
      localProjects.filter((project) => !inAccount.has(project.id)).map((project) => project.id),
    );
  }, [accountProjects, localProjects]);

  /**
   * One list, newest first — the same list the account dropdown used to show,
   * out of the same function. This page and that menu each used to compose
   * their own answer from the same helpers and quietly disagreed; see
   * `libraryProjects`, which now holds the rules and the reason.
   *
   * Nothing is deleted by listing. The local shelf is untouched on disk; a
   * draft you didn't save simply stops pretending it is filed.
   */
  const projects = useMemo(
    () => libraryProjects({ accountProjects, localProjects, owedIds: owedSaveIds(user?.uid) }),
    [accountProjects, localProjects, user?.uid],
  );

  useEffect(() => {
    if (readCookPilotWasSignedIn()) warmSavedProjectsRead();
  }, []);

  /** Who the page is for right now, for a read that answers after they left. */
  const uidNow = useRef<string | null>(null);
  uidNow.current = user?.uid ?? null;
  const refresh = useCallback(async () => {
    if (!user) return;
    const stillHere = () => uidNow.current === user.uid;
    setLoading(true);
    setError(null);
    try {
      const unlocksRead = loadCookbookProjectUnlocks(user.uid);
      const next = await loadPrintProjectSummaries(user.uid);
      // No local→server unlock backfill here any more: unlocks are written by
      // the RevenueCat webhook, and the client is denied write access to them.
      // Two collection reads for the whole account, not two point lookups per
      // project — see `loadCookbookProjectUnlocks`.
      const { ids: unlockedIds, partnerIds: partnerUnlockIds } = await unlocksRead;
      if (!stillHere()) return;
      const purchasedProjectIds = new Set(
        next.filter((project) => unlockedIds.has(project.id)).map((project) => project.id),
      );
      // Nothing is deleted on the way to the list. An automatic sweep of an
      // old autosave bug's forks used to run here; it also caught deliberate
      // books made from an older one, and was retired in December 2026
      // (docs/closeout-review-2026-12.md, B4).
      setPurchasedIds(purchasedProjectIds);
      setPartnerIds(partnerUnlockIds);
      setAccountProjects(next);
      // This account now holds these books, so this device's copies of them are
      // redundant. Only ever after a SUCCESSFUL read — a failed one is the
      // absence of an answer, not proof the account has anything, and the whole
      // point of the shelf is that it doesn't lose books to a bad connection.
      pruneLocalProjects(next, user.uid);
      setLocalProjects(loadLocalProjects(user?.uid ?? null).map(summarizePrintProject));
    } catch {
      if (stillHere()) setError("We couldn’t load your projects. Try again.");
    } finally {
      if (stillHere()) setLoading(false);
    }
    // Keyed on the uid, not the User object: Firebase hands `onAuthStateChanged`
    // a fresh object on every token refresh (roughly hourly), and depending on
    // the object identity re-ran this whole load — every project document and
    // both unlock collections — for an account that hadn't changed. The print
    // page already keys its own account effects this way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      // No auto-opened sign-in modal. This page has something to show a signed
      // out visitor now — the books on this device's shelf — and throwing a
      // dialog over them buries the thing they came for. Signing in is one
      // click away from the empty state and from each on-device book.
      setLoading(false);
      return;
    }
    void refresh();
    // Same reasoning as `refresh` above — a token refresh must not re-trigger
    // the load. Signing in or out still changes the uid, so this still fires.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user?.uid, refresh]);

  // Recipes come first, so the library is always read. Saved prints of one
  // recipe lead the projects: Print waits to know whether a recipe has one.
  const wantsLibrary = Boolean(user) && !loading && !error;
  const accountProjectIds = [...accountProjects]
    .sort((a, b) => Number(isSinglePrint(b)) - Number(isSinglePrint(a)))
    .map((project) => project.id)
    .join(",");
  const loadYourRecipes = useCallback(async () => {
    if (!user) return;
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      // Shows what has arrived as it arrives. A delete made while the rest
      // load is applied to each later part too, so it doesn't come back.
      libraryEditsRef.current = { gone: new Set(), hidden: [] };
      await loadLibrary(user.uid, accountProjectIds ? accountProjectIds.split(",") : [], (part) => {
        if (uidNow.current !== user.uid) return;
        const { gone, hidden } = libraryEditsRef.current;
        const replaced = new Set(hidden.map((entry) => entry.id));
        setLibrary({
          docs: [...part.docs.filter((entry) => !gone.has(entry.id) && !replaced.has(entry.id)), ...hidden],
          projects: part.projects,
        });
      });
      if (uidNow.current === user.uid) setLibrarySettled(true);
    } catch {
      setLibraryError("We couldn’t load your recipes. Try again.");
    } finally {
      setLibraryLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, accountProjectIds]);

  useEffect(() => {
    if (wantsLibrary && !library && !libraryLoading && !libraryError) void loadYourRecipes();
  }, [wantsLibrary, library, libraryLoading, libraryError, loadYourRecipes]);

  // Only projects still listed: one deleted here leaves the library's copy.
  // Signed out, the recipes this browser kept. Just after signing in those are
  // still on their way into the account (`adoptLocalHistory`), so they are held
  // here until the next read of it, rather than vanish as they move.
  const inThisBrowser = useLocalHistory();
  const movingIn = useRef<{ uid: string | null; rows: Map<string, LocalHistoryEntry> }>({ uid: null, rows: new Map() });
  const libraryRows = useMemo<LibraryRow[]>(() => {
    const uid = user?.uid ?? null;
    if (!uid) return ready ? buildLibraryRows(inThisBrowser, []) : [];
    if (movingIn.current.uid !== uid) movingIn.current = { uid, rows: new Map() };
    inThisBrowser.forEach((entry) => movingIn.current.rows.set(entry.id, entry));
    if (!library) return [];
    const listed = new Set(accountProjectIds.split(","));
    const held = new Set(library.docs.map((entry) => entry.id));
    const moving = Array.from(movingIn.current.rows.values()).filter((entry) => !held.has(entry.id));
    return buildLibraryRows([...library.docs, ...moving], library.projects.filter((project) => listed.has(project.id)));
  }, [library, accountProjectIds, inThisBrowser, ready, user?.uid]);

  /** Every project worth listing, and the saved print each recipe reopens. */
  const settled = !user || librarySettled || Boolean(libraryError);
  const { listed: shelf, printOf } = useMemo(() => shelve(projects, libraryRows, settled), [projects, libraryRows, settled]);
  const singles = useMemo(() => projects.filter(isSinglePrint), [projects]);
  const printsKnown =
    settled || singles.every(({ id }) => !accountProjects.some((entry) => entry.id === id) || library?.projects.some((entry) => entry.id === id));

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  /** Projects holding a recipe the search finds. */
  const projectsMatchingRecipes = useMemo(
    () => new Set(query.trim() ? visibleLibraryRows(libraryRows, query).flatMap((row) => row.projects.map((ref) => ref.id)) : []),
    [query, libraryRows],
  );
  const found = (project: PrintProjectSummary) =>
    terms.length === 0 ||
    terms.every((term) => projectListTitle(project).toLowerCase().includes(term)) ||
    projectsMatchingRecipes.has(project.id);

  function arrangeProjects(): PrintProjectSummary[] {
    const ofKind =
      projectFilter === "all" ? shelf : projectFilter === "single" ? singles : shelf.filter((project) => projectType(project) === projectFilter);
    const time = (project: PrintProjectSummary) => Number(project.updatedAt || project.createdAt) || 0;
    return ofKind.filter(found).sort((a, b) => {
      if (projectSort === "az") {
        return projectListTitle(a).localeCompare(projectListTitle(b), undefined, { sensitivity: "base", numeric: true });
      }
      return projectSort === "oldest" ? time(a) - time(b) : time(b) - time(a);
    });
  }

  /**
   * Prints these recipes, or puts them in a new project or one they have:
   * always as copies, so the saved recipes and every other project stay as they
   * are. A recipe already set up to print reopens as they left it.
   */
  const startFromRecipes = async (chosen: LibraryRow[], target: StartTarget): Promise<boolean> => {
    setLibraryError(null);
    const used = (as: "cookbook" | "cards" | "pages" | "print" | "saved_print" | "project") =>
      track("saved_recipes_used", { as, recipes: chosen.length, of: libraryRows.length, signedIn: Boolean(user) });
    const savedPrint = target === "print" && chosen.length === 1 ? printOf.get(chosen[0]!.key) : undefined;
    if (savedPrint) {
      used("saved_print");
      router.push(`/print?project=${encodeURIComponent(savedPrint)}`);
      return true;
    }
    const into = typeof target === "object" ? target.project.id : undefined;
    const type = typeof target === "object" || target === "print" ? null : target;
    // Opening the project files whatever is open, as it does from its tile.
    if (
      !into &&
      !startInPlaceOfWorkingProject(items, meta, clearQueue, () => startNewProject({ cookbook: type === "cookbook", fromRecipes: true }))
    ) {
      // The open project has edits its save hasn't caught up with, and the
      // device can't hold a copy. Say so rather than leave the button dead.
      setLibraryError(OPEN_PROJECT_STILL_SAVING);
      return false;
    }
    const held = await stashPendingImport({
      kind: "ready",
      recipes: copiesOfLibraryRows(chosen),
      alreadyKept: true,
      intoProject: into,
      opensAs: type ? OPENS_AS[type] : undefined,
    });
    if (!held) {
      setLibraryError("We couldn’t open those recipes. Try again.");
      return false;
    }
    used(into ? "project" : (type ?? "print"));
    router.push(into ? `/print?project=${encodeURIComponent(into)}` : "/print");
    return true;
  };

  /**
   * A project or recipes deleted here, toward noticing a recipe replaced by
   * hand: imported from home, then the old one deleted (lib/replaceIntent).
   * A match earns the Change recipe tip, shown when /print next opens.
   */
  function noteDiscarded(projectIds: string[], recipeIds: string[]) {
    const match = recordReplaceEntry(
      { kind: "discarded", at: Date.now(), owner: user?.uid ?? null, projectIds, recipeIds },
      { keepTip: true },
    );
    if (match) track("recipe_replaced_by_hand", { route: match.route, ...changeRecipeTipHistory() });
  }

  async function deleteFromLibrary(rows: LibraryRow[]) {
    noteDiscarded(
      rows.flatMap((row) => row.projects.map((project) => project.id)),
      rows.map((row) => row.item.id),
    );
    const here = rows.flatMap((row) => row.libraryDocIds);
    forgetLocally(here);
    here.forEach((id) => movingIn.current.rows.delete(id));
    if (!user) return;
    try {
      const { deletedIds, hidden } = await removeLibraryRows(user.uid, rows);
      const gone = new Set(deletedIds);
      deletedIds.forEach((id) => libraryEditsRef.current.gone.add(id));
      libraryEditsRef.current.hidden.push(...hidden);
      setLibrary((current) =>
        current ? { ...current, docs: [...current.docs.filter((entry) => !gone.has(entry.id)), ...hidden] } : current,
      );
    } catch {
      setLibraryError("Those recipes couldn’t be deleted. Try again.");
    }
  }

  /** Saves a separate copy of a project, and puts it first in the list. */
  async function duplicate(project: PrintProjectSummary) {
    if (!user || duplicating) return;
    setNotice(null);
    setDuplicating(project.id);
    try {
      const copy = await duplicatePrintProject(user.uid, project.id);
      if (uidNow.current !== user.uid) return;
      setAccountProjects((current) => [summarizePrintProject(copy), ...current]);
      // Its recipes are in it from now on, for search and "In 2 projects".
      setLibrary((current) => (current ? { ...current, projects: [copy, ...current.projects] } : current));
      track("project_duplicated", { kind: project.kind ?? "printProject", recipes: project.recipeCount });
    } catch {
      setNotice("We couldn’t duplicate that project. Try again.");
    } finally {
      setDuplicating(null);
    }
  }

  /** Bought, by the account's unlocks or, for a book only on this device, its local one. */
  function projectPurchased(project: PrintProjectSummary): boolean {
    if (partnerIds.has(project.id)) return false;
    return localOnlyIds.has(project.id) ? isCookbookProjectUnlocked(project.id) : purchasedIds.has(project.id);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    // A paid cookbook is never deleted, however the request got here.
    if (!projectDeletable(pendingDelete, projectPurchased(pendingDelete))) {
      setPendingDelete(null);
      return;
    }
    // Forget that these recipes ever became this project. Without it, printing
    // them again would file straight back into a document that has just been
    // deleted, and the deletion would look like it had not worked.
    forgetProjectId(pendingDelete.id);
    noteDiscarded([pendingDelete.id], []);
    clearOwedSave(pendingDelete.id);
    // A book that only exists on this device has no account document to delete
    // — drop it from the shelf and we're done. No sign-in required to remove
    // something that was never in an account.
    if (localOnlyIds.has(pendingDelete.id)) {
      deleteLocalProject(pendingDelete.id);
      setLocalProjects(loadLocalProjects(user?.uid ?? null).map(summarizePrintProject));
      setPendingDelete(null);
      return;
    }
    if (!user) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deletePrintProject(user.uid, pendingDelete.id);
      // Its collection, link, submissions and their photos go with it. Best
      // effort: CookPilot also removes a collection whose book is gone the
      // next time its link is used.
      if (collectRecipesLive()) void deleteCollectionForProject(pendingDelete.id);
      setAccountProjects((current) => current.filter((project) => project.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch {
      // In the dialog, which is still open over the page.
      setDeleteError("We couldn’t delete that project. Check your connection and try again.");
    } finally {
      setDeleting(false);
    }
  }

  /**
   * Renames a project where it is listed, without opening it.
   *
   * Every copy of the book takes the new name together: the account document,
   * this device's shelf copy, and the working copy when this is the book still
   * open on this device. Leaving any of them on the old name would have it
   * come back: a reopen recovers a device copy that differs from the account,
   * and an open book saves its own name on its next autosave.
   */
  async function confirmRename(name: string) {
    const project = pendingRename;
    if (!project) return;
    const isWorkingCopy = meta.projectId === project.id;
    if (localOnlyIds.has(project.id)) {
      renameLocalProject(project.id, name);
      if (isWorkingCopy) setProjectTitle(name);
      setLocalProjects(loadLocalProjects(user?.uid ?? null).map(summarizePrintProject));
      setPendingRename(null);
      return;
    }
    if (!user) return;
    setRenaming(true);
    setRenameError(null);
    try {
      const renamed = await renamePrintProject(user.uid, project.id, name);
      renameLocalProject(project.id, name, renamed);
      if (isWorkingCopy) {
        setProjectTitle(name);
        followRenamedRevision(project.id, renamed.fromRevision, renamed.revision);
      }
      setAccountProjects((current) =>
        current.map((entry) =>
          entry.id === project.id
            ? { ...entry, title: name, revision: renamed.revision, updatedAt: renamed.updatedAt }
            : entry,
        ),
      );
      setLocalProjects(loadLocalProjects(user?.uid ?? null).map(summarizePrintProject));
      track("project_renamed", { from: "projects", kind: project.kind ?? "printProject" });
      setPendingRename(null);
    } catch {
      setRenameError("We couldn’t rename that project. Try again.");
    } finally {
      setRenaming(false);
    }
  }

  /** Said of a book bought outright, and never that one wasn't (Amelia, 2027-01-01).
      A book only on this device has no account document, so its unlock is the one
      recorded here until the purchase reaches the account. */
  const bought = (project: PrintProjectSummary) =>
    project.kind !== "printProject" &&
    !partnerIds.has(project.id) &&
    (localOnlyIds.has(project.id) ? isCookbookProjectUnlocked(project.id) : purchasedIds.has(project.id));

  const tile = (project: PrintProjectSummary) => (
    <li key={project.id}>
      <ProjectTile
        project={project}
        href={`/print?project=${encodeURIComponent(project.id)}`}
        actions={
          <MoreActions
            className="project-tile__menu"
            label={`More actions for ${projectListTitle(project)}`}
            actions={[
              {
                label: "Rename",
                icon: PencilIcon,
                run: () => {
                  setRenameError(null);
                  setPendingRename(project);
                },
              },
              // Copied from the account's version, so one not there yet can't be.
              ...(user && !localOnlyIds.has(project.id) ? [{ label: "Duplicate", icon: CopyIcon, run: () => void duplicate(project) }] : []),
              // No delete on a book someone paid for (projectDeletable).
              ...(projectDeletable(project, projectPurchased(project))
                ? [{ label: "Delete", icon: TrashIcon, danger: true, run: () => setPendingDelete(project) }]
                : []),
            ]}
          />
        }
      >
        {duplicating === project.id ? (
          <span role="status">Duplicating…</span>
        ) : (
          <>
            <p>
              {PROJECT_TYPE_NAMES[projectType(project)]} · {project.recipeCount} recipe{project.recipeCount === 1 ? "" : "s"}
            </p>
            <p><TileFacts project={project} /></p>
          </>
        )}
        {bought(project) && (
          <p>
            <CheckIcon size={ICON_SIZE.sm} className="mr-cp-1 inline" />
            Purchased
          </p>
        )}
        <CollectNewRecipesBadge count={waitingIn(project.id)} />
        {/* A paid book that the account does not hold yet is the
            one case worth a line, and the line is about the
            PURCHASE, not about storage: signing in is how it
            follows you to another device. */}
        {localOnlyIds.has(project.id) && !user && (
          <p className="mt-cp-1">
            <button type="button" className="relative z-[2] underline underline-offset-2" onClick={() => setShowLogin(true)}>
              Sign in
            </button>{" "}
            to keep this on your other devices.
          </p>
        )}
      </ProjectTile>
    </li>
  );

  const searching = terms.length > 0;
  const showingAll = view === "all";
  const arranged = showingAll ? shelf.filter(found) : arrangeProjects();
  // The stores a new project starts from are read before it can be.
  const recipesLoading = !ready || !queueHydrated || !metaHydrated || (Boolean(user) && !library && !libraryError && !error);
  const nothingYet = !loading && !recipesLoading && !libraryLoading && !error && !libraryError && projects.length === 0 && libraryRows.length === 0;
  const importRecipes = (
    <Link href="/" className="btn btn-primary">
      <PlusIcon size={ICON_SIZE.md} />
      Import recipes
    </Link>
  );
  const signIn = !user && ready && (
    <button type="button" className="btn btn-secondary" onClick={() => setShowLogin(true)}>
      Sign in
    </button>
  );

  // With no projects, their recipes come straight after the heading.
  const compactCreate = showingAll && !searching && !loading && shelf.length === 0;
  const creates = showingAll && !searching;
  const projectsSection = (
    <section aria-labelledby="projects-heading">
      <div className="library-head">
        <h2 id="projects-heading" className="library-head__title">
          Projects {!showingAll && shelf.length > 0 && <span className="library-head__count">{arranged.length.toLocaleString()}</span>}
        </h2>
        {compactCreate && <CreateProject onCreate={startNew} />}
        {showingAll && !compactCreate && arranged.length > 0 && (
          <button type="button" className="btn-ghost btn-compact" onClick={() => chooseView("projects")}>
            View all
          </button>
        )}
        {!showingAll && !loading && (
          <div className="flex items-center gap-cp-1">
            <CreateProject onCreate={startNew} />
            {projects.length > 0 && <>
            <MenuChoiceButton
              label="Filter projects"
              icon={<FilterIcon size={ICON_SIZE.md} />}
              sections={[{
                value: projectFilter,
                onChange: setProjectFilter,
                options: [
                  { value: "all", label: "All projects" },
                  { value: "cookbook", label: "Cookbooks" },
                  { value: "cards", label: "Recipe cards" },
                  { value: "pages", label: "Full pages" },
                  // Prints of one recipe open from the recipe. Here too, so
                  // every saved project is in this list one way or another.
                  ...(singles.length > 0 ? [{ value: "single", label: "Single recipes" }] : []),
                ],
              }]}
            />
            <MenuChoiceButton
              label="Sort projects"
              icon={<SortIcon size={ICON_SIZE.md} />}
              sections={[{
                value: projectSort,
                onChange: setProjectSort,
                options: [
                  { value: "updated", label: "Recently updated" },
                  { value: "oldest", label: "Oldest first" },
                  { value: "az", label: "A to Z" },
                ],
              }]}
            />
            </>}
          </div>
        )}
      </div>
      {error && (
        <div className="mb-cp-3 flex flex-wrap items-center gap-cp-3">
          <p className="field-error" role="alert">{error}</p>
          <button type="button" className="btn btn-secondary btn-compact" onClick={() => void refresh()}>Try again</button>
        </div>
      )}
      {notice && <p className="field-error mb-cp-3" role="alert">{notice}</p>}
      {loading ? (
        <div className="recipe-loading-state min-h-32"><SpinnerIcon size={ICON_SIZE.lg} /><span>Loading projects…</span></div>
      ) : compactCreate ? null : arranged.length === 0 ? (
        <p className="text-cp-small text-ink-soft">{searching || projectFilter !== "all" ? "No projects match." : "No projects yet."}</p>
      ) : (
        <ul className={`project-tiles${creates ? " project-tiles--creates" : showingAll ? " project-tiles--top" : ""}`}>
          {(showingAll ? arranged.slice(0, TOP_PROJECTS) : arranged).map(tile)}
          {/* After the work to go back to (Amelia, 2027-01-01). */}
          {creates && (
            <li>
              <CreateProject tile onCreate={startNew} />
            </li>
          )}
        </ul>
      )}
    </section>
  );

  return (
    <div className="min-h-screen bg-page text-ink">
      <SiteHeader sticky chrome="page" />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-cp-5 px-cp-4 py-cp-5 sm:px-cp-6 sm:py-cp-7">
        <header className="flex min-h-[34px] flex-wrap items-center justify-between gap-cp-3">
          <h1 className="text-cp-hero-sm font-extrabold leading-[1.08] tracking-[-0.04em]">My recipes</h1>
          {!nothingYet && importRecipes}
        </header>

        {nothingYet ? (
          <EmptyState
            icon={<BookIcon size={28} />}
            title="No recipes yet"
            description={
              user ? "Recipes you import are kept here, ready to print again." : "Recipes you import are kept here, ready to print again. Sign in to see the ones in your account."
            }
            action={
              <div className="flex flex-wrap items-center justify-center gap-cp-3">
                {importRecipes}
                {signIn}
                <CreateProject onCreate={startNew} />
              </div>
            }
          />
        ) : (
          <>
            <div className="library-tools">
              <SearchField
                className="library-tools__search"
                placeholder="Search recipes and projects"
                label="Search recipes and projects"
                value={query}
                onChange={setQuery}
              />
              <SegmentedControl<LibraryView>
                // Switching swaps the whole page, so the highlight just moves.
                animate={false}
                label="Show"
                value={view}
                onChange={chooseView}
                options={[
                  { id: "all", label: "All" },
                  { id: "recipes", label: "Recipes" },
                  { id: "projects", label: "Projects" },
                ]}
              />
            </div>
            {view !== "recipes" && projectsSection}
            {view === "projects" && !user && ready && (
              <div className="flex flex-wrap items-center gap-cp-3">
                <p className="text-cp-small text-ink-soft">Your projects are saved to your account.</p>
                {signIn}
              </div>
            )}
            {/* An account that couldn't be read isn't an empty one: under that
                message, nothing says there are no recipes. */}
            {view !== "projects" && !(showingAll && error && libraryRows.length === 0) && (
              <RecipeLibrary
                // Whoever this is, from the start: a choice made by one cook is never
                // another's.
                key={`${user?.uid ?? ""}:${chooseAll}`}
                rows={libraryRows}
                query={query}
                signedIn={Boolean(user)}
                ownsStudio={ownsStudio}
                projects={user ? shelf.filter((project) => !localOnlyIds.has(project.id)) : NO_PROJECTS}
                chooseAll={chooseAll}
                loading={recipesLoading}
                loadingMore={Boolean(user) && libraryLoading}
                printsKnown={printsKnown}
                // Under the projects that couldn't be read, it is said once.
                error={libraryError ?? (view === "recipes" && user ? error : null)}
                onRetry={() => {
                  setLibraryError(null);
                  if (error) void refresh();
                  else if (!librarySettled) void loadYourRecipes();
                }}
                onSignIn={() => setShowLogin(true)}
                onStart={startFromRecipes}
                onDelete={deleteFromLibrary}
              />
            )}
          </>
        )}
      </main>

      {/* The same footer the rest of the site has. This page is where someone
          goes looking for work they cannot find, which is exactly when they
          want Contact us and the FAQ — and it was the one page without them. */}
      <SiteFooter />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete project?"
        description={<>“{pendingDelete ? projectListTitle(pendingDelete) : ""}” will be permanently removed from your account.</>}
        confirmLabel="Delete project"
        confirmIcon={<TrashIcon size={ICON_SIZE.sm} />}
        busy={deleting}
        error={deleteError}
        onCancel={() => {
          setDeleteError(null);
          setPendingDelete(null);
        }}
        onConfirm={() => void confirmDelete()}
      />

      <RenameProjectDialog
        open={pendingRename !== null}
        name={pendingRename ? projectListTitle(pendingRename) : ""}
        busy={renaming}
        error={renameError}
        onCancel={() => setPendingRename(null)}
        onSave={(name) => void confirmRename(name)}
      />

      {showLogin && !user && <CookPilotLoginDialog onClose={() => setShowLogin(false)} onAuthenticated={() => setShowLogin(false)} />}
    </div>
  );
}
