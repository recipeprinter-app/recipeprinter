import { useEffect, useRef } from "react";
import type { User } from "firebase/auth";
import { knownAccountRevision, markWorkingCopyEdited, unsavedEditsBase } from "@/lib/workingBase";
import { LOADED_BASELINE } from "@/lib/printAutosave";
import { uploadableLocalPhotosIn } from "@/lib/photoStorage";
import { SAVE_WAIT_MS, saveBeforeSignOut } from "@/lib/sessionEnd";
import { useBookIdentityStore, usePrintJobStore, useProjectMetaStore, useSaveStateStore } from "./stores";

const LOOK_EVERY_MS = 100;

/**
 * Sign out saves the open project first (lib/sessionEnd). Waits for the save
 * under way, sends the change still inside autosave's pause, and answers
 * whether the account now has it all, photos included. Not in time is a no.
 *
 * Only for a project that is being kept: one recipe is a quick print nobody
 * asked to keep, and leaving with it says nothing, as it always has.
 */
export function useSaveBeforeSignOut({ user, kept, fingerprint, save }: {
  user: User | null;
  /** Saves itself, or was promised a save that hasn't landed. */
  kept: boolean;
  fingerprint: () => string;
  save: () => Promise<void>;
}) {
  const { projectAttachChecked, savedProjectId } = useBookIdentityStore();
  const { items } = usePrintJobStore();
  const { meta } = useProjectMetaStore();
  const { saveStatus, projectLoading, saveInFlightRef, queuedSaveRef, lastSavedFingerprintRef, unsavedOnScreenRef } = useSaveStateStore();
  const now = useRef({ user, kept, fingerprint, save, projectAttachChecked, savedProjectId, items, meta, saveStatus, projectLoading });
  // After the commit, not while rendering: at an account change the page is
  // asked about the project as the last account had it.
  useEffect(() => {
    now.current = { user, kept, fingerprint, save, projectAttachChecked, savedProjectId, items, meta, saveStatus, projectLoading };
  });

  useEffect(() => {
    const unsaved = () => {
      const { savedProjectId, fingerprint } = now.current;
      if (!savedProjectId) return false;
      if (saveInFlightRef.current || queuedSaveRef.current) return true;
      const saved = lastSavedFingerprintRef.current;
      return saved !== LOADED_BASELINE && saved !== fingerprint();
    };
    unsavedOnScreenRef.current = unsaved;
    const stop = saveBeforeSignOut(async () => {
      let sent = false;
      for (const until = Date.now() + SAVE_WAIT_MS; Date.now() < until; ) {
        const { user, kept, savedProjectId, items, meta, saveStatus, projectLoading, projectAttachChecked, save } = now.current;
        if (!user) return true;
        const busy = projectLoading || !projectAttachChecked || saveInFlightRef.current || queuedSaveRef.current !== null;
        if (!busy) {
          if (savedProjectId ? !unsaved() : !kept) {
            return !savedProjectId || (await uploadableLocalPhotosIn({ items, meta })) === 0;
          }
          // Refused as out of date, or a change nobody has asked to keep yet
          // (a mode never saved): neither is this press's to settle.
          if (sent || saveStatus === "conflict" || !kept) return false;
          sent = true;
          void save();
        }
        await new Promise((resolve) => setTimeout(resolve, LOOK_EVERY_MS));
      }
      return false;
    });
    return () => {
      stop();
      unsavedOnScreenRef.current = () => false;
    };
    // Registered once; everything it reads goes through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/**
 * A session that ended by itself leaves the project open, and it can still be
 * edited. Nothing is attached then, so autosave's own note that the copy has
 * moved past its saved version (autosave.ts) isn't made: signing back in called
 * it "Saved" and the edits went nowhere. Noted here instead.
 */
export function useSignedOutEdits(user: User | null, workingId: string, fingerprint: () => string) {
  const { items } = usePrintJobStore();
  const { meta, hydrated } = useProjectMetaStore();
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (user || !hydrated || !items || knownAccountRevision(workingId) === null || unsavedEditsBase(workingId) !== null) {
      before.current = null;
      return;
    }
    const now = fingerprint();
    if (before.current !== null && before.current !== now) markWorkingCopyEdited();
    before.current = now;
    // Every render: the fingerprint covers settings this hook isn't handed.
  });
}
