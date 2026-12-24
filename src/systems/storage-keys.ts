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
 * Where what tells the player from anyone else in a room is kept, for as long as the page's tab is open.
 */
const WHO_KEY = "rotline.who";

/**
 * Finds what tells whoever plays in this tab from anyone else in a room, so a host knows them when they come
 * back after dropping out or loading the page again. It's made up, says nothing of them, and goes with the tab.
 *
 * @returns It
 */
export function whoHere(): string {
  const [, known] = tryCatchSync(() => window.sessionStorage.getItem(WHO_KEY));
  const who = known ?? Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, "0")).join("");

  tryCatchSync(() => window.sessionStorage.setItem(WHO_KEY, who));

  return who;
}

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
