import type { TNullable } from "@eoussama/core";
import type { TRoomKey } from "../net/rooms";
import type { TQuickKind } from "../net/rooms-protocol";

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
 * Where what tells the player from anyone else is kept, for as long as the page's tab is open.
 */
const WHO_KEY = "rotline.who";

/**
 * How many hosts a player is still known by, the latest they met.
 */
const KNOWN_BY = 24;

/**
 * What tells the player from anyone else, by whom it was told to.
 */
const WHO = new Map<string, string>();

/**
 * Finds what tells whoever plays in this tab from anyone else in a room, so its host knows them when they come
 * back after dropping out or loading the page again. It's made up, says nothing of them, and goes with the tab.
 * Each host hears something else, or one of them could pass for the player with the next.
 *
 * @param code The room's code
 * @param host The host's number in it
 * @returns It
 */
export function whoFor(code: string, host: number): string {
  const place = `${code}/${host}`;

  if (WHO.size === 0) {
    Object.entries(readSaved(WHO_KEY, "sessionStorage") ?? {}).forEach(([met, who]) => WHO.set(met, String(who)));
  }

  const who = WHO.get(place) ?? Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, "0")).join("");

  WHO.delete(place);
  WHO.set(place, who);
  [...WHO.keys()].slice(0, -KNOWN_BY).forEach(met => WHO.delete(met));
  tryCatchSync(() => window.sessionStorage.setItem(WHO_KEY, JSON.stringify(Object.fromEntries(WHO))));

  return who;
}

/**
 * Where what gets the player back into the room they're in is kept, for as long as the page's tab is open.
 */
const ROOM_KEY = "rotline.room";

/**
 * How long after its page was closed a room of strangers is gone back into, in milliseconds. Friends have the
 * room's code to come back with whenever they like.
 */
const STRANGERS_WAIT = 120_000;

/**
 * What gets the player back into the room they were in, as who they were.
 */
export interface TKeptRoom extends TRoomKey {
  /** What brought strangers together in it, or `null` for a room among friends */
  readonly kind: TNullable<TQuickKind>;
  /** When the page was last known to be open, in milliseconds since the epoch */
  readonly at: number;
}

/**
 * Finds the room the player was in as the page was closed or loaded again.
 *
 * @returns It, or `null` with none, or none that's still worth going back to
 */
export function keptRoom(): TNullable<TKeptRoom> {
  const { code, key, kind = null, at = 0 } = readSaved(ROOM_KEY, "sessionStorage") as Partial<TKeptRoom> | null ?? {};

  return typeof code === "string" && typeof key === "string" && (kind === null || Date.now() - at < STRANGERS_WAIT) ? { code, key, kind, at } : null;
}

/**
 * Keeps what gets the player back into the room they're in, or lets go of it.
 *
 * @param room It, or `null` once they've left
 */
export function keepRoom(room: TNullable<TKeptRoom>): void {
  tryCatchSync(() => (room ? window.sessionStorage.setItem(ROOM_KEY, JSON.stringify(room)) : window.sessionStorage.removeItem(ROOM_KEY)));
}

/**
 * Reads something the game saved. Storage can be unavailable (private browsing, blocked cookies) or hold
 * anything, so every failure reads as nothing.
 *
 * @param key Where it's kept
 * @param storage What keeps it: for good, or for as long as the page's tab is open
 * @returns It, to be checked before it's used, or nothing
 */
export function readSaved(key: string, storage: "localStorage" | "sessionStorage" = "localStorage"): unknown {
  const [, saved] = tryCatchSync(() => JSON.parse(window[storage].getItem(key) ?? "null") as unknown);

  return saved;
}
