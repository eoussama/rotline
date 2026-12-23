import type { TProgress } from "../core/progress";

import { tryCatchSync } from "@eoussama/core";

import { readProgress } from "../core/progress";



/**
 * Where progress is kept in the browser.
 */
const STORAGE_KEY = "rotline.progress";

/**
 * Loads what the player keeps from run to run, or nothing on a first visit. Storage can be
 * unavailable (private browsing, blocked cookies) or hold anything, so every failure falls back
 * quietly to a fresh start.
 *
 * @returns The progress
 */
export function loadProgress(): TProgress {
  const [, saved] = tryCatchSync(() => JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as unknown);

  return readProgress(saved);
}

/**
 * Saves what the player keeps from run to run. When storage is unavailable it lasts until the
 * page closes.
 *
 * @param progress The progress
 */
export function saveProgress(progress: TProgress): void {
  tryCatchSync(() => window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)));
}

/**
 * Tells whenever the game saves progress in another tab.
 *
 * @param saved Told what it saved
 */
export function onSavedElsewhere(saved: (progress: TProgress) => void): void {
  window.addEventListener("storage", ({ key, newValue }) => {
    if (key === STORAGE_KEY && newValue !== null) {
      saved(loadProgress());
    }
  });
}
