import type { TVec } from "./vec";

import { add, distance, normalize, scale, sub } from "./vec";



/**
 * The kinds of things a kill can drop.
 */
export type TDropKind = "coin" | "ammo";

/**
 * How kills drop pickups.
 */
export interface TDropRules {
  /** Coins in a coin drop at round 1 */
  readonly coinValue: number;
  /** Extra coins per coin drop for each round after the first */
  readonly coinValuePerRound: number;
  /** The chance a kill also drops ammo, from 0 to 1 */
  readonly ammoChance: number;
}

/**
 * One thing dropped by a kill.
 */
export interface TDrop {
  readonly kind: TDropKind;
  /** Coins for a coin drop, rounds for an ammo drop */
  readonly amount: number;
}

/**
 * Rolls what a kill drops: always coins, sometimes ammo too. While the player is low on ammo,
 * every kill drops ammo, so a run can't dead-end with an empty gun.
 *
 * @param round The current round
 * @param rules The drop rules
 * @param ammoRounds Rounds in an ammo drop
 * @param lowOnAmmo Whether the player is low on ammo
 * @param random Returns a number from 0 up to 1
 * @returns The drops
 */
export function rollDrops(round: number, rules: TDropRules, ammoRounds: number, lowOnAmmo: boolean, random: () => number): TDrop[] {
  const drops: TDrop[] = [{ kind: "coin", amount: rules.coinValue + (round - 1) * rules.coinValuePerRound }];

  if (lowOnAmmo || random() < rules.ammoChance) {
    drops.push({ kind: "ammo", amount: ammoRounds });
  }

  return drops;
}

/**
 * Pulls a pickup toward the player once they come close enough.
 *
 * @param pickup The pickup's position
 * @param player The player's position
 * @param radius How close the player must be for the pull to start
 * @param speed How fast pickups fly, in world units per second
 * @param seconds The time passed
 * @returns The pickup's new position, never past the player
 */
export function magnetStep(pickup: TVec, player: TVec, radius: number, speed: number, seconds: number): TVec {
  const gap = distance(pickup, player);

  if (gap > radius || gap === 0) {
    return pickup;
  }

  return add(pickup, scale(normalize(sub(player, pickup)), Math.min(speed * seconds, gap)));
}
