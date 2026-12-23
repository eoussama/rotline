import type { TDrop } from "./drops";
import type { TRandom } from "./random";



/**
 * What a supply chest holds: points that grow with the round up to a most, magazines, something that
 * heals, and now and then a free upgrade.
 */
const SUPPLIES = {
  points: { from: 150, perRound: 50, most: 1200 },
  ammo: 2,
  medkit: 0.35,
  cache: 0.1,
} as const;

/**
 * The coins a chest's points come in, from the most worth down, and how many points go into the
 * smaller ones, so it's a shower of them.
 */
const BIG_COIN = 100;
const SMALL_COIN = 10;
const IN_SMALL = 100;

/**
 * Rolls what a supply chest throws out as it opens.
 *
 * @param round The current round
 * @param random The dice
 * @returns What it throws out
 */
export function rollSupplies(round: number, random: TRandom): TDrop[] {
  const { from, perRound, most } = SUPPLIES.points;
  const points = Math.min(most, from + perRound * round);
  const big = Math.floor((points - IN_SMALL) / BIG_COIN);
  const small = Math.floor((points - big * BIG_COIN) / SMALL_COIN);
  const several = (count: number, drop: TDrop): TDrop[] => Array.from<TDrop>({ length: count }).fill(drop);

  return [
    ...several(big, { kind: "coin", amount: BIG_COIN }),
    ...several(small, { kind: "coin", amount: SMALL_COIN }),
    ...several(SUPPLIES.ammo, { kind: "ammo", amount: 1 }),
    { kind: random() < SUPPLIES.medkit ? "medkit" : "syringe", amount: 1 },
    ...several(random() < SUPPLIES.cache ? 1 : 0, { kind: "cache", amount: 1 }),
  ];
}
