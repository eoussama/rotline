import type { TCrit } from "../content/weapons";
import type { TRandom } from "./random";



/**
 * Adds a gun's, mod's or perk's odds of a critical hit to others.
 *
 * @param odds The odds so far
 * @param more What's added to them, if anything
 * @returns The odds together, never past certain
 */
export function addCrit(odds: TCrit, more: TCrit | undefined): TCrit {
  return more ? { chance: Math.min(1, odds.chance + more.chance), times: odds.times + more.times } : odds;
}

/**
 * Rolls whether a hit is critical.
 *
 * @param odds How likely it is, and how many times as hard it lands
 * @param random The random generator
 * @returns What its damage is multiplied by: 1 for a plain hit
 */
export function rollCrit(odds: TCrit | undefined, random: TRandom): number {
  return odds && random() < odds.chance ? odds.times : 1;
}
