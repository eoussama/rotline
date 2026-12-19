import type { TNullable } from "@eoussama/core";
import type { TPowerUpId } from "../content/power-ups";
import type { TRandom } from "./random";

import { POWER_UPS } from "../content/power-ups";
import { pickOne } from "./random";



/**
 * The power-ups that last a while, and the seconds each has left.
 */
export type TBuffs = Readonly<Record<"doublePoints" | "instakill", number>>;

/**
 * How power-ups drop.
 */
export interface TPowerUpRules {
  /** The chance a kill drops one, from 0 to 1 */
  readonly chance: number;
  /** The most that drop in a round */
  readonly perRound: number;
}

/**
 * No power-up running.
 *
 * @returns The buffs
 */
export function createBuffs(): TBuffs {
  return { doublePoints: 0, instakill: 0 };
}

/**
 * Starts a power-up that lasts, or restarts its timer if it's already running.
 *
 * @param buffs The buffs
 * @param id The power-up
 * @returns The new buffs; unchanged for one that works at once
 */
export function grant(buffs: TBuffs, id: TPowerUpId): TBuffs {
  return id === "doublePoints" || id === "instakill" ? { ...buffs, [id]: POWER_UPS[id].seconds } : buffs;
}

/**
 * Runs the timers down.
 *
 * @param buffs The buffs
 * @param seconds The time passed
 * @returns The new buffs
 */
export function tickBuffs(buffs: TBuffs, seconds: number): TBuffs {
  return { doublePoints: Math.max(0, buffs.doublePoints - seconds), instakill: Math.max(0, buffs.instakill - seconds) };
}

/**
 * Rolls whether a kill drops a power-up, and which.
 *
 * @param random The random generator
 * @param dropped How many dropped this round so far
 * @param rules How power-ups drop
 * @returns The power-up, or `null`
 */
export function rollPowerUp(random: TRandom, dropped: number, rules: TPowerUpRules): TNullable<TPowerUpId> {
  if (dropped >= rules.perRound || random() >= rules.chance) {
    return null;
  }

  const ids = Object.keys(POWER_UPS) as TPowerUpId[];

  return pickOne(ids, random);
}
