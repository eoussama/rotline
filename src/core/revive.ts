import type { TNullable } from "@eoussama/core";

import { REVIVE } from "../content/perks";



/**
 * What getting back up costs, and where it comes from: the points in hand first, as they're no use to the
 * dead, then the bank.
 */
export interface TRansom {
  readonly price: number;
  readonly hand: number;
  readonly bank: number;
}

/**
 * Works out what it costs to get back up: more the later the round, and far more each time in a run.
 *
 * @param round The round the player died in
 * @param used How many times they got back up this run already
 * @returns The price
 */
export function revivePrice(round: number, used: number): number {
  const { base, perRound, again, step } = REVIVE;

  return Math.round((base + perRound * round) * again ** used / step) * step;
}

/**
 * Splits a price between the points in hand and the bank.
 *
 * @param price The price
 * @param hand The points in hand
 * @param bank The points banked
 * @returns What comes from each, or `null` when both together don't cover it
 */
export function ransom(price: number, hand: number, bank: number): TNullable<TRansom> {
  const fromHand = Math.min(price, Math.max(0, Math.floor(hand)));

  return price - fromHand <= bank ? { price, hand: fromHand, bank: price - fromHand } : null;
}
