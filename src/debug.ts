import type { TNullable } from "@eoussama/core";
import { SETTINGS } from "./settings";



/**
 * Testing switches read from the page address, such as `?zombies=200&invincible&rich`.
 */
export interface TDebugSwitches {
  /**
   * Endless mode: keep this many zombies alive, with no rounds. `null` plays rounds.
   */
  readonly zombies: TNullable<number>;
  /** Whether the player ignores damage */
  readonly invincible: boolean;
  /** Whether runs start with plenty of points: enough to open every station and buy everything */
  readonly rich: boolean;
}

/**
 * Reads the testing switches from a query string.
 *
 * @param search The query string, such as `?zombies=200&invincible`
 * @returns The switches
 */
export function readDebugSwitches(search: string): TDebugSwitches {
  const params = new URLSearchParams(search);
  const requested = Number.parseInt(params.get("zombies") ?? "", 10);

  return {
    zombies: Number.isFinite(requested) ? Math.min(Math.max(requested, 0), SETTINGS.endless.max) : null,
    invincible: params.has("invincible"),
    rich: params.has("rich"),
  };
}

/**
 * The testing switches for this page.
 */
export const DEBUG: TDebugSwitches = readDebugSwitches(typeof window === "undefined" ? "" : window.location.search);
