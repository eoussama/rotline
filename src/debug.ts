import { SETTINGS } from "./settings";



/**
 * Testing switches read from the page address, such as `?zombies=200&invincible`.
 */
export interface TDebugSwitches {
  /** How many zombies to keep alive, instead of the default */
  readonly zombies: number;
  /** Whether the player ignores damage */
  readonly invincible: boolean;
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
    zombies: Number.isFinite(requested) ? Math.min(Math.max(requested, 0), SETTINGS.horde.max) : SETTINGS.horde.target,
    invincible: params.has("invincible"),
  };
}

/**
 * The testing switches for this page.
 */
export const DEBUG: TDebugSwitches = readDebugSwitches(typeof window === "undefined" ? "" : window.location.search);
