import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";
import { getFirebaseApp } from "./client";
import { FIREBASE_EMULATOR, useFirebaseEmulators } from "./emulators";

// Lazy, never initializes Storage during server prerender (see client.ts).
// App Check is initialized inside getFirebaseApp(), so SDK Storage calls
// (uploadBytes/getDownloadURL) are attested — note that `<img>` loads of a
// download URL are plain browser GETs and can't be (see appCheck.ts).
let storageInstance: FirebaseStorage | null = null;

/**
 * How long a request that keeps failing is tried again before it is given up.
 * The SDK's own ten minutes (two for reading a link) held the photo picker on
 * "Adding…" and a save on its photos for all of it (2026-12-30). This limits
 * only the retries: an upload that is under way, however slow, still finishes.
 * What gives up is kept in the browser and uploaded by a later save.
 */
const RETRY_WINDOW_MS = 15_000;

export function getFirebaseStorage(): FirebaseStorage {
  if (!storageInstance) {
    storageInstance = getStorage(getFirebaseApp());
    storageInstance.maxUploadRetryTime = RETRY_WINDOW_MS;
    storageInstance.maxOperationRetryTime = RETRY_WINDOW_MS;
    if (useFirebaseEmulators) {
      connectStorageEmulator(storageInstance, FIREBASE_EMULATOR.host, FIREBASE_EMULATOR.storagePort);
    }
  }
  return storageInstance;
}
