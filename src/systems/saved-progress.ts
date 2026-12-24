import type { TProgress } from "../core/progress";

import { tryCatchSync } from "@eoussama/core";

import { readProgress } from "../core/progress";
import { DEV } from "../dev";
import { PROGRESS_KEY, readSaved } from "./storage-keys";



/**
 * Loads what the player keeps from run to run, or nothing on a first visit or when what's saved can't be
 * read.
 *
 * @returns The progress
 */
export function loadProgress(): TProgress {
  return readProgress(readSaved(PROGRESS_KEY));
}

/**
 * Saves what the player keeps from run to run. When storage is unavailable, and always in dev mode, it
 * lasts until the page closes.
 *
 * @param progress The progress
 */
export function saveProgress(progress: TProgress): void {
  if (!DEV.on) {
    tryCatchSync(() => window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)));
  }
}

/**
 * Tells whenever the game saves progress in another tab, unless this one is in dev mode, which goes its
 * own way.
 *
 * @param saved Told what it saved
 */
export function onSavedElsewhere(saved: (progress: TProgress) => void): void {
  window.addEventListener("storage", ({ key, newValue }) => {
    if (!DEV.on && key === PROGRESS_KEY && newValue !== null) {
      saved(loadProgress());
    }
  });
}
