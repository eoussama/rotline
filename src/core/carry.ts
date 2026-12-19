import type { TVec } from "./vec";

import { add, scale } from "./vec";



/**
 * How carrying and throwing props works.
 */
export interface TCarryRules {
  /** Which props can be picked up, by name, and what the prompt calls them */
  readonly props: Readonly<Record<string, string>>;
  /** What an explosive barrel is called */
  readonly barrel: string;
  /** How far from the player's feet a carried prop is set down */
  readonly setDown: number;
  /** How much slower the player walks carrying something */
  readonly slow: number;
  /** How fast a throw flies across the ground, and how hard it lifts */
  readonly throwSpeed: number;
  readonly throwLift: number;
  /** How hard a thrown prop hits a zombie, and how far it shoves it */
  readonly damage: number;
  readonly knockback: number;
}

/**
 * Lists where to try setting a carried prop down, best first: straight ahead at arm's length, a
 * little to either side, then closer in, then the same behind, so it lands in the nearest clear
 * spot the way the player faces.
 *
 * @param feet Where the player stands
 * @param facing The way they face, a unit vector
 * @param distance Arm's length
 * @returns The spots, best first
 */
export function setDownSpots(feet: TVec, facing: TVec, distance: number): TVec[] {
  const spots: TVec[] = [];

  for (const way of [1, -1]) {
    for (const reach of [1, 0.7]) {
      for (const turn of [0, 0.5, -0.5, 1, -1]) {
        const angle = Math.atan2(facing.y, facing.x) + turn + (way < 0 ? Math.PI : 0);

        spots.push(add(feet, scale({ x: Math.cos(angle), y: Math.sin(angle) }, distance * reach)));
      }
    }
  }

  return spots;
}
