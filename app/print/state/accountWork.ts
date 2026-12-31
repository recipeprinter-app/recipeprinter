"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { User } from "firebase/auth";
import { closeAccountWork } from "@/lib/releaseWorkingProject";
import { forgetWorkingBase, markWorkingCopyEdited } from "@/lib/workingBase";
import { claimWorkingCopy, mustClose, workingCopyOwner } from "@/lib/workOwner";
import { useBookIdentityStore, usePrintJobStore, useProjectMetaStore, useQueueStore, useSaveStateStore } from "./stores";

/**
 * Whose project is open, as the account changes (lib/workOwner,
 * docs/keeping-work-safe.md rule 10).
 *
 * Called above every effect that saves, attaches or opens, because effects run
 * in source order and refs are written at once: by the time any of those can
 * read them, another account's project is off the screen and its save identity
 * is gone. Keyed on the uid, not the User object: Firebase hands out a fresh
 * object on every token refresh, and an account that has not changed must not
 * be torn down hourly.
 */
export function useAccountWork(user: User | null) {
  const router = useRouter();
  const identity = useBookIdentityStore();
  const queue = useQueueStore();
  const projectMeta = useProjectMetaStore();
  const { replaceJob } = usePrintJobStore();
  const { lastSavedFingerprintRef, lastAttemptedFingerprintRef, queuedSaveRef, adoptionOverwriteApprovedRef, unsavedOnScreenRef, setSaveStatus } =
    useSaveStateStore();
  const uid = user?.uid ?? null;
  const workingId = identity.workingId(projectMeta.meta.projectId);
  const hydrated = queue.hydrated && projectMeta.hydrated;
  /** Whether this page has shown someone signed in, so leaving is news here. */
  const wasSignedIn = useRef(false);

  useEffect(() => {
    if (!hydrated) return;
    const owner = workingCopyOwner(workingId);
    if (owner && mustClose(owner, uid)) {
      if (unsavedOnScreenRef.current()) markWorkingCopyEdited();
      const closed = closeAccountWork(
        queue.items,
        projectMeta.meta,
        owner,
        () => {
          queue.clear();
          replaceJob([]);
        },
        () => {
          queuedSaveRef.current = null;
          forgetWorkingBase();
          projectMeta.startNewProject();
        },
      );
      // They pressed Sign out: the page has nothing of theirs left to show.
      if (closed && uid === null && wasSignedIn.current) router.push("/");
    } else if (uid) {
      // Begun signed out, or theirs already. The id is written down with it, so
      // a reload still knows which project the owner is about.
      if (!projectMeta.meta.projectId) projectMeta.setProjectId(workingId);
      claimWorkingCopy(workingId, uid);
    }
    wasSignedIn.current = uid !== null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the account and the project are the triggers; the rest is read as of now
  }, [uid, workingId, hydrated]);

  useEffect(() => {
    // Its document, revision, check and keep belonged to the last account.
    identity.resetForAccount(uid);
    lastSavedFingerprintRef.current = null;
    lastAttemptedFingerprintRef.current = null;
    // An approval to overwrite was given for one document in one account. It is
    // not permission to write over anything in the next one.
    adoptionOverwriteApprovedRef.current = false;
    // A "Saved" left over from the previous account is a claim about a document
    // this one may not even have.
    setSaveStatus(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `identity`'s calls only touch refs and state setters
  }, [uid]);
}
