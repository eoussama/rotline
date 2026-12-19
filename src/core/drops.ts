import type { TVec } from "./vec";

import { add, distance, normalize, scale, sub } from "./vec";



/**
 * The kinds of things a kill can drop.
 */
export type TDropKind = "coin" | "ammo";

/**
 * A tier of coin: what it's worth, and how often it drops.
 */
export interface TCoinTier {
  readonly value: number;
  /** Its weight at round 1, against the other tiers */
  readonly weight: number;
  /** How much its weight changes with each round after the first */
  readonly perRound: number;
  /** The least a zombie must be worth to drop it: weak ones never drop the rich tiers */
  readonly minWorth: number;
  /** How much weight it gains for each point the zombie is worth, so tougher ones drop it more */
  readonly perWorth: number;
}

/**
 * How kills drop pickups.
 */
export interface TDropRules {
  /** The coin tiers, from the least worth to the most */
  readonly coins: readonly TCoinTier[];
  /** The chance a kill also drops ammo, from 0 to 1 */
  readonly ammoChance: number;
}

/**
 * One thing dropped by a kill.
 */
export interface TDrop {
  readonly kind: TDropKind;
  /** Points for a coin drop, magazines for an ammo drop */
  readonly amount: number;
}

/**
 * Rolls which tier of coin drops. Weak zombies only drop the low tiers; tougher ones can drop
 * richer coins, more often the more they're worth.
 *
 * @param round The current round
 * @param worth How much the zombie is worth, 1 for a walker
 * @param tiers The coin tiers
 * @param random Returns a number from 0 up to 1
 * @returns The tier's index
 */
export function rollCoinTier(round: number, worth: number, tiers: readonly TCoinTier[], random: () => number): number {
  const weights = tiers.map(tier => (worth >= tier.minWorth ? Math.max(0, tier.weight + tier.perRound * (round - 1)) + tier.perWorth * worth : 0));
  let roll = random() * weights.reduce((total, weight) => total + weight, 0);

  for (const [index, weight] of weights.entries()) {
    roll -= weight;

    if (roll < 0) {
      return index;
    }
  }

  return 0;
}

/**
 * Finds the tier of a coin by what it's worth, for its look.
 *
 * @param value What the coin is worth
 * @param tiers The coin tiers
 * @returns The tier's index, or 0 for a value no tier has
 */
export function coinTierOf(value: number, tiers: readonly TCoinTier[]): number {
  return Math.max(0, tiers.findIndex(tier => tier.value === value));
}

/**
 * Rolls what a kill drops: always a coin, of a tier rolled by the round and the zombie, sometimes
 * a magazine of ammo too. While the player is low on ammo, every kill drops ammo, so a run can't
 * dead-end with an empty gun.
 *
 * @param round The current round
 * @param worth How much the zombie is worth, 1 for a walker
 * @param rules The drop rules
 * @param lowOnAmmo Whether the player is low on ammo
 * @param random Returns a number from 0 up to 1
 * @returns The drops
 */
export function rollDrops(round: number, worth: number, rules: TDropRules, lowOnAmmo: boolean, random: () => number): TDrop[] {
  const tier = rules.coins[rollCoinTier(round, worth, rules.coins, random)];
  const drops: TDrop[] = [{ kind: "coin", amount: tier?.value ?? 0 }];

  if (lowOnAmmo || random() < rules.ammoChance) {
    drops.push({ kind: "ammo", amount: 1 });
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
