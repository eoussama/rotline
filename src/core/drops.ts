import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";

import { pickWeighted } from "./random";
import { add, distance, normalize, scale, sub } from "./vec";



/**
 * The kinds of things a kill can drop: a coin, a magazine, a Butcher's cache, or something that
 * heals, a syringe or a medkit.
 */
export type TDropKind = "coin" | "ammo" | "cache" | "syringe" | "medkit";

/**
 * The drops that heal the player.
 */
export type THealKind = Extract<TDropKind, "syringe" | "medkit">;

/**
 * Checks whether a drop heals the player.
 *
 * @param kind The drop
 * @returns Whether it heals
 */
export function isHeal(kind: TDropKind): kind is THealKind {
  return kind === "syringe" || kind === "medkit";
}

/**
 * Checks whether a player has a use for a drop now: one that heals waits until they're hurt, rather than being
 * wasted, and a cache until they're done with the cards they have.
 *
 * @param kind The drop
 * @param hurt Whether they're hurt
 * @param busy Whether they're picking from cards
 * @returns Whether they do
 */
export function isWanted(kind: TDropKind, hurt: boolean, busy = false): boolean {
  return kind === "cache" ? !busy : hurt || !isHeal(kind);
}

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
 * How kills drop things that heal: the chance any kill drops a syringe; the chance a medkit drops
 * from a zombie worth at least some points, for each point it's worth, so tougher ones drop one
 * more often and a boss always does; and how many times likelier both are while the player is
 * badly hurt.
 */
export interface THealDrops {
  readonly syringe: number;
  readonly medkit: { readonly from: number; readonly perWorth: number };
  readonly wounded: number;
}

/**
 * How kills drop pickups.
 */
export interface TDropRules {
  /** The coin tiers, from the least worth to the most */
  readonly coins: readonly TCoinTier[];
  /** The chance a kill also drops ammo, from 0 to 1 */
  readonly ammoChance: number;
  readonly heals: THealDrops;
}

/**
 * What the player needs, which a kill's drops make up for.
 */
export interface TDropNeeds {
  /** Whether they're low on ammo, which every kill then drops */
  readonly lowOnAmmo: boolean;
  /** Whether they're badly hurt, which makes healing drops likelier */
  readonly wounded: boolean;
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

  return pickWeighted(weights, random) ?? 0;
}

/**
 * Finds the tier of a coin by what it's worth, for its look: the richest tier it's worth at least,
 * so a coin a round doubled still looks like the coin it was.
 *
 * @param value What the coin is worth
 * @param tiers The coin tiers
 * @returns The tier's index, or 0 for a value under every tier
 */
export function coinTierOf(value: number, tiers: readonly TCoinTier[]): number {
  return Math.max(0, tiers.findLastIndex(tier => tier.value <= value));
}

/**
 * Rolls what a kill drops: always a coin, of a tier rolled by the round and the zombie, sometimes
 * a magazine of ammo too, and now and then a medkit or a syringe. While the player is low on ammo,
 * every kill drops ammo, so a run can't dead-end with an empty gun; while they're badly hurt,
 * healing drops come likelier.
 *
 * @param round The current round
 * @param worth How much the zombie is worth, 1 for a walker
 * @param rules The drop rules
 * @param needs What the player needs
 * @param random Returns a number from 0 up to 1
 * @returns The drops
 */
export function rollDrops(round: number, worth: number, rules: TDropRules, needs: TDropNeeds, random: () => number): TDrop[] {
  const tier = rules.coins[rollCoinTier(round, worth, rules.coins, random)];
  const drops: TDrop[] = [{ kind: "coin", amount: tier?.value ?? 0 }];

  if (needs.lowOnAmmo || random() < rules.ammoChance) {
    drops.push({ kind: "ammo", amount: 1 });
  }

  const heal = healDrop(worth, rules.heals, needs.wounded, random());

  if (heal) {
    drops.push({ kind: heal, amount: 1 });
  }

  return drops;
}

/**
 * Rolls whether a kill drops something that heals: a medkit, from a zombie tough enough, before a
 * syringe.
 *
 * @param worth How much the zombie is worth, 1 for a walker
 * @param heals How healing drops come
 * @param wounded Whether the player is badly hurt
 * @param roll A number from 0 up to 1
 * @returns What it drops, or `null`
 */
export function healDrop(worth: number, heals: THealDrops, wounded: boolean, roll: number): THealKind | null {
  const boost = wounded ? heals.wounded : 1;
  const medkit = worth >= heals.medkit.from ? Math.min(1, heals.medkit.perWorth * worth * boost) : 0;

  if (roll < medkit) {
    return "medkit";
  }

  return roll < medkit + heals.syringe * boost ? "syringe" : null;
}

/**
 * How long something that reached a player waits, out of sight, for word that they got it, in seconds.
 */
const WORD = 1;

/**
 * Has something that reached a player wait for word that they got it, on a device that's told so. With none, it
 * wasn't taken, and it's there again.
 *
 * @param waited How long it's waited, in seconds
 * @param seconds The time passed
 * @returns How long it has now, or `null` once it's waited enough
 */
export function awaitWord(waited: number, seconds: number): TNullable<number> {
  return waited + seconds < WORD ? waited + seconds : null;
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
