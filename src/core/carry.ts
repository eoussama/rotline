import type { TNullable } from "@eoussama/core";
import type { TBox, TVec } from "./vec";

import { add, closestInBox, dot, length, scale, sub } from "./vec";



/**
 * How squarely ahead a thing must lie to stand in a walker's way: the cosine of the widest angle
 * off its heading, a little over 70 degrees.
 */
const AHEAD = 0.3;

/**
 * Lists where to try setting a carried prop down, best first: straight ahead at arm's length, then
 * twice as far, for when the tile right ahead is too close, then closer in, then the same turned a
 * little to either side, then more, then behind, so it lands in the nearest clear spot the way the
 * player faces, in line with them where it can.
 *
 * @param feet Where the player stands
 * @param facing The way they face, a unit vector
 * @param distance Arm's length
 * @returns The spots, best first
 */
export function setDownSpots(feet: TVec, facing: TVec, distance: number): TVec[] {
  const spots: TVec[] = [];

  for (const way of [1, -1]) {
    for (const turn of [0, 0.5, -0.5, 1, -1]) {
      for (const reach of [1, 2, 0.7]) {
        const angle = Math.atan2(facing.y, facing.x) + turn + (way < 0 ? Math.PI : 0);

        spots.push(add(feet, scale({ x: Math.cos(angle), y: Math.sin(angle) }, distance * reach)));
      }
    }
  }

  return spots;
}

/**
 * Wears a breakable thing down by a blow, a throw or a blast.
 *
 * @param health Its health
 * @param amount How much the blow takes
 * @returns The health it has left, never below nothing, and whether that broke it
 */
export function wearOf(health: number, amount: number): { readonly health: number; readonly broken: boolean } {
  const left = Math.max(0, health - amount);

  return { health: left, broken: left <= 0 };
}

/**
 * Finds the thing standing in a walker's way: the nearest within reach of it, ahead of the way it
 * heads.
 *
 * @param position The walker's middle
 * @param heading The way it heads, a unit vector
 * @param reach How far from its middle a thing can be, to its nearest edge
 * @param items The things around it
 * @param blocks Gets the ground a thing blocks
 * @returns The thing in its way, or `null`
 */
export function blockingAhead<T>(position: TVec, heading: TVec, reach: number, items: Iterable<T>, blocks: (item: T) => TBox): TNullable<T> {
  let best: TNullable<T> = null;
  let nearest = reach;

  for (const item of items) {
    const way = sub(closestInBox(position, blocks(item)), position);
    const gap = length(way);

    // Standing inside it, it's in the way whichever way the walker heads.
    if (gap <= nearest && (gap === 0 || dot(way, heading) / gap >= AHEAD)) {
      best = item;
      nearest = gap;
    }
  }

  return best;
}

/**
 * Finds how battered a thing looks for the health it has left: whole until it's hit, then a step
 * worse for each share of its health lost, the worst just before it breaks.
 *
 * @param health The health it has left
 * @param most Its health when whole
 * @param stages How many battered looks there are
 * @returns The look, 0 for whole up to `stages`
 */
export function wearStage(health: number, most: number, stages: number): number {
  return health >= most ? 0 : Math.min(stages, Math.max(1, Math.ceil((1 - health / most) * stages)));
}
