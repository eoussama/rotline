import type { TGrid, TTile } from "./grid";
import type { TVec } from "./vec";

import { inBounds, isSolid } from "./grid";
import { normalize, ZERO } from "./vec";



/**
 * Step costs: straight moves cost 10, diagonal ones 14, about 10 times √2.
 */
const STRAIGHT = 10;
const DIAGONAL = 14;

/**
 * The eight neighbor offsets, with their step cost: straight ones first, each diagonal one after both it goes between.
 */
const NEIGHBORS: readonly (readonly [number, number, number])[] = [
  [1, 0, STRAIGHT],
  [-1, 0, STRAIGHT],
  [0, 1, STRAIGHT],
  [0, -1, STRAIGHT],
  [1, 1, DIAGONAL],
  [1, -1, DIAGONAL],
  [-1, 1, DIAGONAL],
  [-1, -1, DIAGONAL],
];

/**
 * The way each of those steps goes, a unit long.
 */
const WAYS: readonly TVec[] = NEIGHBORS.map(([x, y]) => normalize({ x, y }));

/**
 * What marks a tile whose steps were looked at, beside a bit for each of the eight it allows.
 */
const LOOKED = 1 << NEIGHBORS.length;

/**
 * Distances from every tile to a target, and the direction to walk from each tile to get closer.
 */
export interface TFlowField {
  readonly target: TTile;
  readonly distance: Float64Array;
  readonly directionX: Float32Array;
  readonly directionY: Float32Array;
  /** The steps each tile allows, a bit for each neighbor, on every tile worked out */
  readonly steps: Uint16Array;
  /**
   * The tiles worked out, by index: those that reach the target, and the blocked rim around them,
   * which points back out onto them. Every other tile has no distance and no direction.
   */
  readonly touched: readonly number[];
}

/**
 * What crossing some tiles costs on top of the step onto them, by index, as so many tiles' walk: the
 * walls the player built, which zombies break through when the way round is longer.
 */
export type TTolls = ReadonlyMap<number, number>;

/**
 * No tolls at all.
 */
const FREE: TTolls = new Map();

/**
 * Finds which neighbors a tile can be left for. Diagonal steps may not cut wall corners, nor lead onto, off or past
 * tiles that take breaking through.
 *
 * @param grid The grid
 * @param index The tile's index
 * @param tolls The tiles that take breaking through
 * @returns A bit for each neighbor that's open, and the one that marks it as looked at
 */
function stepsFrom(grid: TGrid, index: number, tolls: TTolls): number {
  const { width, height, solid } = grid;
  const x = index % width;
  const free = tolls.size === 0;
  let right = x + 1 < width && !solid[index + 1];
  let left = x > 0 && !solid[index - 1];
  let down = index + width < width * height && !solid[index + width];
  let up = index >= width && !solid[index - width];
  const straight = LOOKED | (right ? 1 : 0) | (left ? 2 : 0) | (down ? 4 : 0) | (up ? 8 : 0);

  if (!free) {
    if (tolls.has(index)) {
      return straight;
    }

    right &&= !tolls.has(index + 1);
    left &&= !tolls.has(index - 1);
    down &&= !tolls.has(index + width);
    up &&= !tolls.has(index - width);
  }

  return straight
    | (right && down && !solid[index + width + 1] && (free || !tolls.has(index + width + 1)) ? 16 : 0)
    | (right && up && !solid[index - width + 1] && (free || !tolls.has(index - width + 1)) ? 32 : 0)
    | (left && down && !solid[index + width - 1] && (free || !tolls.has(index + width - 1)) ? 64 : 0)
    | (left && up && !solid[index - width - 1] && (free || !tolls.has(index - width - 1)) ? 128 : 0);
}

/**
 * Computes the flow field toward a target tile. Tiles that cannot reach it, or only by a longer
 * walk than the reach, keep an infinite distance and no direction. Only the tiles that reach the
 * target are worked out, so a big world costs no more than the open ground near the target.
 *
 * @param grid The grid
 * @param target The tile everything flows to
 * @param reuse A field computed before on the same grid, whose buffers are reused rather than made
 * anew; it's overwritten
 * @param reach How long a walk the field covers, in tiles, tolls left out
 * @param tolls What crossing some tiles costs on top of the walk
 * @returns The flow field
 */
export function computeFlowField(grid: TGrid, target: TTile, reuse?: TFlowField, reach = Infinity, tolls: TTolls = FREE): TFlowField {
  const { width } = grid;
  const size = width * grid.height;
  const fits = reuse?.distance.length === size;
  const distance = fits ? reuse.distance : new Float64Array(size).fill(Infinity);
  const directionX = fits ? reuse.directionX : new Float32Array(size);
  const directionY = fits ? reuse.directionY : new Float32Array(size);
  const steps = fits ? reuse.steps : new Uint16Array(size);
  const touched: number[] = [];

  // Only what the last field touched needs clearing.
  for (const index of fits ? reuse.touched : []) {
    distance[index] = Infinity;
    directionX[index] = 0;
    directionY[index] = 0;
    steps[index] = 0;
  }

  if (isSolid(grid, target.x, target.y)) {
    return { target, distance, directionX, directionY, steps, touched };
  }

  // Tiles wait by how many straight steps away they are. No step is shorter than that, so none of those that wait
  // together lead anywhere sooner than another, and they need no sorting.
  const furthest = Math.max(0, ...tolls.values()) * STRAIGHT + DIAGONAL;
  const waiting: number[][] = Array.from({ length: Math.ceil(furthest / STRAIGHT) + 2 }, () => []);
  const offsets = NEIGHBORS.map(([dx, dy]) => dy * width + dx);
  const start = target.y * width + target.x;
  // The tolls paid on the way to each tile that took any, so the reach only counts the walk.
  const paid = new Map<number, number>();
  let left = 1;

  distance[start] = 0;
  touched.push(start);
  waiting[0]!.push(start);

  for (let round = 0; left > 0; round++) {
    const { [round % waiting.length]: ring } = waiting;

    left -= ring!.length;

    for (const index of ring!) {
      const base = distance[index]!;

      // It was reached by a shorter way since, or as short a one.
      if (steps[index] !== 0 || base < round * STRAIGHT) {
        continue;
      }

      const open = stepsFrom(grid, index, tolls);
      // Paid on leaving the tile, as the field is worked out from the target back.
      const toll = tolls.size > 0 ? (tolls.get(index) ?? 0) * STRAIGHT : 0;
      const tolled = toll + (paid.size > 0 ? (paid.get(index) ?? 0) : 0);

      steps[index] = open;

      for (let step = 0; step < NEIGHBORS.length; step++) {
        if ((open & (1 << step)) === 0) {
          continue;
        }

        const next = index + offsets[step]!;
        const before = distance[next]!;
        const walk = base + toll + NEIGHBORS[step]![2];

        if (walk < before && walk - tolled <= reach * STRAIGHT) {
          if (before === Infinity) {
            touched.push(next);
          }

          if (tolled > 0 || paid.has(next)) {
            paid.set(next, tolled);
          }

          distance[next] = walk;
          waiting[Math.floor(walk / STRAIGHT) % waiting.length]!.push(next);
          left++;
        }
      }
    }

    ring!.length = 0;
  }

  // Blocked tiles beside reached ones point back out, for anything nudged into a wall.
  for (let at = 0, reached = touched.length; at < reached; at++) {
    const index = touched[at]!;
    const x = index % width;
    const y = (index - x) / width;

    for (let step = 0; step < NEIGHBORS.length; step++) {
      const next = index + offsets[step]!;

      if (steps[next] === 0 && inBounds(grid, x + NEIGHBORS[step]![0], y + NEIGHBORS[step]![1])) {
        steps[next] = stepsFrom(grid, next, tolls);
        touched.push(next);
      }
    }
  }

  for (const index of touched) {
    const open = steps[index]!;
    let best = distance[index]!;
    let way: TVec = ZERO;

    for (let step = 0; step < NEIGHBORS.length; step++) {
      if ((open & (1 << step)) === 0) {
        continue;
      }

      const next = index + offsets[step]!;
      const value = distance[next]! + (tolls.size > 0 ? (tolls.get(next) ?? 0) * STRAIGHT : 0);

      if (value < best) {
        best = value;
        way = WAYS[step]!;
      }
    }

    directionX[index] = way.x;
    directionY[index] = way.y;
  }

  return { target, distance, directionX, directionY, steps, touched };
}

/**
 * Checks whether a field still leads the same ways on a grid that changed, such as far off where the town grew: none of
 * the tiles it was worked out from did.
 *
 * @param field The flow field
 * @param was The grid it was computed on
 * @param now The grid as it is, of the same size
 * @returns Whether it does
 */
export function stillFlows(field: TFlowField, was: TGrid, now: TGrid): boolean {
  const { target, touched } = field;

  return isSolid(was, target.x, target.y) === isSolid(now, target.x, target.y) && touched.every(index => was.solid[index] === now.solid[index]);
}

/**
 * Gets the direction to walk from a tile toward the field's target.
 *
 * @param grid The grid the field was computed on
 * @param field The flow field
 * @param tile The tile to walk from
 * @returns A unit vector, or zero at the target or where the target is unreachable
 */
export function flowDirection(grid: TGrid, field: TFlowField, tile: TTile): TVec {
  if (!inBounds(grid, tile.x, tile.y)) {
    return ZERO;
  }

  const index = tile.y * grid.width + tile.x;

  return { x: field.directionX[index] ?? 0, y: field.directionY[index] ?? 0 };
}

/**
 * Gets the walking distance from a tile to the field's target, in tiles.
 *
 * @param grid The grid the field was computed on
 * @param field The flow field
 * @param tile The tile
 * @returns The distance in tiles, or `Infinity` when unreachable
 */
export function flowDistance(grid: TGrid, field: TFlowField, tile: TTile): number {
  if (!inBounds(grid, tile.x, tile.y)) {
    return Infinity;
  }

  return (field.distance[tile.y * grid.width + tile.x] ?? Infinity) / STRAIGHT;
}
