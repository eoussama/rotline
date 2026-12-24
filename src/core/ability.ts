import type { TAbilityEffect, TAbilitySpec } from "../content/abilities";

import { CHARGE_PER_ROUND } from "../content/abilities";
import { atRank } from "./ranks";
import { wayOf } from "./vec";



/**
 * The most one kill counts toward an ability, however tough the zombie, so a boss alone never
 * charges it.
 */
const MOST_PER_KILL = 6;

/**
 * How much of an ability a kill charges.
 *
 * @param spec The ability
 * @param round The round
 * @param worth How many kills the zombie counts for
 * @returns The share, from 0 to 1
 */
export function chargeFor(spec: TAbilitySpec, round: number, worth: number): number {
  return Math.min(MOST_PER_KILL, Math.max(0, worth)) / (spec.kills + CHARGE_PER_ROUND * Math.max(0, round - 1));
}

/**
 * Gets what an ability does at a survivor's rank.
 *
 * @param spec The ability
 * @param rank The rank, from 1, held to the ranks it has
 * @returns What it does
 */
export function abilityEffect(spec: TAbilitySpec, rank: number): TAbilityEffect {
  return atRank(spec.ranks, rank);
}

/**
 * Lays out a ring of directions, evenly apart.
 *
 * @param count How many
 * @param turn How far the ring is turned, in radians
 * @returns The directions
 */
export function ringOfWays(count: number, turn: number): { readonly x: number; readonly y: number }[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = turn + (index / count) * Math.PI * 2;

    return wayOf(angle);
  });
}
