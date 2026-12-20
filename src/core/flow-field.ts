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
 * The eight neighbor offsets, with their step cost.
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
 * Distances from every tile to a target, and the direction to walk from each tile to get closer.
 */
export interface TFlowField {
  /** The first of the tiles everything flows to */
  readonly target: TTile;
  /** Every tile everything flows to: each tile flows to the nearest */
  readonly targets: readonly TTile[];
  readonly distance: Float64Array;
  readonly directionX: Float32Array;
  readonly directionY: Float32Array;
  /**
   * The tiles worked out, by index: those that reach the target, and the blocked rim around them,
   * which points back out onto them. Every other tile has no distance and no direction.
   */
  readonly touched: readonly number[];
}

/**
 * Checks whether a step between neighbors is allowed. Diagonal steps may not cut wall corners.
 *
 * @param grid The grid
 * @param x The tile column
 * @param y The tile row
 * @param dx The column step
 * @param dy The row step
 * @returns Whether the step is open
 */
function canStep(grid: TGrid, x: number, y: number, dx: number, dy: number): boolean {
  if (isSolid(grid, x + dx, y + dy)) {
    return false;
  }

  return dx === 0 || dy === 0 || (!isSolid(grid, x + dx, y) && !isSolid(grid, x, y + dy));
}

/**
 * A minimal binary heap of tile indices, ordered by distance.
 */
class TileHeap {
  readonly #items: number[] = [];
  readonly #distance: Float64Array;

  /**
   * Creates a heap that orders tiles by the given distances.
   *
   * @param distance The distance of each tile, read when ordering
   */
  constructor(distance: Float64Array) {
    this.#distance = distance;
  }

  /**
   * Whether the heap has no tiles left.
   *
   * @returns Whether it is empty
   */
  get empty(): boolean {
    return this.#items.length === 0;
  }

  /**
   * Adds a tile.
   *
   * @param index The tile index
   */
  push(index: number): void {
    const items = this.#items;
    let child = items.push(index) - 1;

    while (child > 0) {
      const parent = (child - 1) >> 1;

      if (this.#weight(parent) <= this.#weight(child)) {
        break;
      }

      this.#swap(parent, child);
      child = parent;
    }
  }

  /**
   * Removes and returns the closest tile.
   *
   * @returns The tile index
   */
  pop(): number {
    const items = this.#items;
    const top = items[0] ?? -1;
    const last = items.pop();

    if (items.length > 0 && last !== undefined) {
      items[0] = last;
      let parent = 0;

      for (;;) {
        const left = parent * 2 + 1;
        const right = left + 1;
        let smallest = parent;

        if (left < items.length && this.#weight(left) < this.#weight(smallest)) {
          smallest = left;
        }

        if (right < items.length && this.#weight(right) < this.#weight(smallest)) {
          smallest = right;
        }

        if (smallest === parent) {
          break;
        }

        this.#swap(parent, smallest);
        parent = smallest;
      }
    }

    return top;
  }

  /**
   * Gets the distance of the tile at a heap position.
   *
   * @param position The heap position
   * @returns The distance
   */
  #weight(position: number): number {
    return this.#distance[this.#items[position] ?? 0] ?? Infinity;
  }

  /**
   * Swaps two heap positions.
   *
   * @param a The first position
   * @param b The second position
   */
  #swap(a: number, b: number): void {
    const items = this.#items;
    const held = items[a] ?? 0;

    items[a] = items[b] ?? 0;
    items[b] = held;
  }
}

/**
 * Computes the flow field toward a target tile, or several, each tile flowing to the nearest.
 * Tiles that cannot reach one, or only by a longer walk than the reach, keep an infinite distance
 * and no direction. Only the tiles that reach a target are worked out, so a big world costs no
 * more than the open ground near the targets.
 *
 * @param grid The grid
 * @param goal The tile everything flows to, or several, such as where each player stands
 * @param reuse A field computed before on the same grid, whose buffers are reused rather than made
 * anew; it's overwritten
 * @param reach How long a walk the field covers, in tiles
 * @returns The flow field
 */
export function computeFlowField(grid: TGrid, goal: TTile | readonly TTile[], reuse?: TFlowField, reach = Infinity): TFlowField {
  const targets = Array.isArray(goal) ? goal as readonly TTile[] : [goal as TTile];
  const target = targets[0] ?? { x: 0, y: 0 };
  const size = grid.width * grid.height;
  const fits = reuse?.distance.length === size;
  const distance = fits ? reuse.distance : new Float64Array(size).fill(Infinity);
  const directionX = fits ? reuse.directionX : new Float32Array(size);
  const directionY = fits ? reuse.directionY : new Float32Array(size);
  const reached: number[] = [];

  // Only what the last field touched needs clearing.
  for (const index of fits ? reuse.touched : []) {
    distance[index] = Infinity;
    directionX[index] = 0;
    directionY[index] = 0;
  }

  const open = targets.filter(tile => !isSolid(grid, tile.x, tile.y));

  if (open.length === 0) {
    return { target, targets, distance, directionX, directionY, touched: reached };
  }

  const heap = new TileHeap(distance);

  // Every target starts the flood at once, so each tile ends up flowing to the nearest.
  for (const tile of open) {
    const start = tile.y * grid.width + tile.x;

    if (distance[start] !== 0) {
      distance[start] = 0;
      reached.push(start);
      heap.push(start);
    }
  }

  while (!heap.empty) {
    const index = heap.pop();
    const x = index % grid.width;
    const y = (index - x) / grid.width;
    const base = distance[index] ?? Infinity;

    for (const [dx, dy, cost] of NEIGHBORS) {
      if (!canStep(grid, x, y, dx, dy)) {
        continue;
      }

      const next = (y + dy) * grid.width + x + dx;
      const before = distance[next] ?? Infinity;

      if (base + cost < before && base + cost <= reach * STRAIGHT) {
        if (before === Infinity) {
          reached.push(next);
        }

        distance[next] = base + cost;
        heap.push(next);
      }
    }
  }

  // Blocked tiles beside reached ones point back out, for anything nudged into a wall.
  const rim = new Set<number>();

  for (const index of reached) {
    const x = index % grid.width;
    const y = (index - x) / grid.width;

    for (const [dx, dy] of NEIGHBORS) {
      const next = (y + dy) * grid.width + x + dx;

      if (inBounds(grid, x + dx, y + dy) && (distance[next] ?? Infinity) === Infinity) {
        rim.add(next);
      }
    }
  }

  const touched = [...reached, ...rim];

  for (const index of touched) {
    const x = index % grid.width;
    const y = (index - x) / grid.width;
    let best = distance[index] ?? Infinity;
    let step: TVec = ZERO;

    for (const [dx, dy] of NEIGHBORS) {
      const next = (y + dy) * grid.width + x + dx;
      const value = inBounds(grid, x + dx, y + dy) ? distance[next] ?? Infinity : Infinity;

      if (value < best && canStep(grid, x, y, dx, dy)) {
        best = value;
        step = { x: dx, y: dy };
      }
    }

    const direction = normalize(step);

    directionX[index] = direction.x;
    directionY[index] = direction.y;
  }

  return { target, targets, distance, directionX, directionY, touched };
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
