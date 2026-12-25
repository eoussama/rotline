import type { TNullable } from "@eoussama/core";
import type { TTile } from "./grid";
import type { TBox, TVec } from "./vec";

import { add, closestInBox, dot, length, scale, sub, wayOf } from "./vec";



/**
 * How squarely ahead a thing must lie to stand in a walker's way: the cosine of the widest angle
 * off its heading, a little over 70 degrees.
 */
const AHEAD = 0.3;

/**
 * Health too small to count: what's left over when the fractions of many blows are taken off one by one.
 */
const TRACE = 1e-6;

/**
 * How long a struck thing shakes, in seconds, and how far either way at first, in world units.
 */
export const SHAKE = { seconds: 0.25, distance: 1.5, rate: 70 } as const;

/**
 * Finds how far to one side a struck thing is as it shakes, less as it settles.
 *
 * @param left How many seconds it still shakes
 * @returns How far from where it stands, in world units
 */
export function shakeSway(left: number): number {
  return Math.sin(left * SHAKE.rate) * SHAKE.distance * (left / SHAKE.seconds);
}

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

        spots.push(add(feet, scale(wayOf(angle), distance * reach)));
      }
    }
  }

  return spots;
}

/**
 * How strongly the spot a carried thing goes down on is drawn to line up: toward the things the
 * player set down before, more when it carries their row on, and toward the town's walls.
 */
export interface TMagnet {
  readonly placed: number;
  readonly row: number;
  readonly wall: number;
}

/**
 * What the ground around a spot holds, for the magnet.
 */
export interface TMagnetGround {
  /** Whether a tile is clear to set a thing down on */
  readonly clear: (tile: TTile) => boolean;
  /** Whether a thing the player set down takes a tile */
  readonly placed: (tile: TTile) => boolean;
  /** Whether a tile is a wall */
  readonly wall: (tile: TTile) => boolean;
}

/**
 * The four sides of a tile.
 */
const SIDES: readonly TTile[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

/**
 * Picks the tile a carried thing goes down on: the tile ahead, or a clear one beside it that lines
 * up with what the player already set down, or failing that with a wall, so walls go up in clean
 * rows without lining every one up by hand. A tile beside the one ahead wins only when its pull
 * outweighs how far it is from it.
 *
 * @param ahead The clear tile straight ahead
 * @param ground What the ground around holds
 * @param magnet How strongly each pulls
 * @returns The tile, and whether the magnet moved it or held it in line
 */
export function snapTile(ahead: TTile, ground: TMagnetGround, magnet: TMagnet): { readonly tile: TTile; readonly snapped: boolean } {
  const pull = (tile: TTile): number => {
    let best = 0;

    for (const side of SIDES) {
      const next = { x: tile.x + side.x, y: tile.y + side.y };

      if (ground.placed(next)) {
        // Carrying a row on: the thing beside it has another beyond, in the same line.
        const row = ground.placed({ x: next.x + side.x, y: next.y + side.y }) ? magnet.row : 0;

        best = Math.max(best, magnet.placed + row);
      }
      else if (ground.wall(next)) {
        best = Math.max(best, magnet.wall);
      }
    }

    return best;
  };

  let tile = ahead;
  let score = -pull(ahead);

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const near = { x: ahead.x + dx, y: ahead.y + dy };

      if ((dx !== 0 || dy !== 0) && ground.clear(near)) {
        const nearScore = Math.hypot(dx, dy) - pull(near);

        if (nearScore < score) {
          tile = near;
          score = nearScore;
        }
      }
    }
  }

  return { tile, snapped: score < 0 };
}

/**
 * Wears a breakable thing down by a blow, a throw or a blast.
 *
 * @param health Its health
 * @param amount How much the blow takes
 * @returns The health it has left, never below nothing, and whether that broke it
 */
export function wearOf(health: number, amount: number): { readonly health: number; readonly broken: boolean } {
  const left = health - amount;
  // Fractions of a blow don't add up exactly: a trace too small to matter doesn't hold anything together.
  const broken = left < TRACE;

  return { health: broken ? 0 : left, broken };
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
