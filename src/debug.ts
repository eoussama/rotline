import type { TNullable } from "@eoussama/core";
import type { TPerkId } from "./content/perks";
import type { TGunId } from "./content/weapons";

import { PERKS } from "./content/perks";
import { GUNS } from "./content/weapons";
import { SETTINGS } from "./settings";



/**
 * Testing switches read from the page address, such as `?zombies=200&invincible&rich&round=10`,
 * the town's seed, such as `?seed=rot`, a gun to start with, such as `?gun=launcher`, and perks to
 * start with, such as `?perks=kickback,secondWind`.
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
  /** The round the run starts at, such as 10 for the first boss */
  readonly round: number;
  /** The seed every run's town grows from, such as `?seed=rot`, or `null` for the title's own */
  readonly seed: TNullable<string>;
  /** A gun every run starts with in hand, such as `?gun=railGun`, or `null` for the pistol alone */
  readonly gun: TNullable<TGunId>;
  /** Perks every run starts with, such as `?perks=kickback,secondWind` */
  readonly perks: readonly TPerkId[];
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
    round: Math.max(1, Number.parseInt(params.get("round") ?? "", 10) || 1),
    seed: params.get("seed")?.trim() || null,
    gun: Object.keys(GUNS).find(id => id === params.get("gun")) as TGunId | undefined ?? null,
    perks: (Object.keys(PERKS) as TPerkId[]).filter(id => params.get("perks")?.split(",").includes(id)),
  };
}

/**
 * The testing switches for this page.
 */
export const DEBUG: TDebugSwitches = readDebugSwitches(typeof window === "undefined" ? "" : window.location.search);
