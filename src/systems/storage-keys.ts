import { tryCatchSync } from "@eoussama/core";



/**
 * Where the player's preferences are kept in the browser.
 */
export const PREFERENCES_KEY = "rotline.preferences";

/**
 * Where what the player keeps from run to run is kept in the browser.
 */
export const PROGRESS_KEY = "rotline.progress";

/**
 * Reads something the game saved. Storage can be unavailable (private browsing, blocked cookies) or hold
 * anything, so every failure reads as nothing.
 *
 * @param key Where it's kept
 * @returns It, to be checked before it's used, or nothing
 */
export function readSaved(key: string): unknown {
  const [, saved] = tryCatchSync(() => JSON.parse(window.localStorage.getItem(key) ?? "null") as unknown);

  return saved;
}
