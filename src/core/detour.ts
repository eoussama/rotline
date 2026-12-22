import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";

import { isDefined } from "@eoussama/core";



/**
 * The eight ways from a cell to the next, straight ones first, so a way round stays straight where
 * it can.
 */
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/**
 * Finds a short way round what holds a walker up, finer than the tiles its route follows: the
 * shortest over small cells spreading out from where it stands, never cutting a corner.
 *
 * @param from Where the walker stands
 * @param cell How wide each cell is
 * @param reach How far either way from the walker to look
 * @param open Whether the walker fits at a point
 * @param done Whether a point is far enough: past what holds it up
 * @returns Where it turns along the way and where it ends, or `null` with no way round in reach
 */
export function findDetour(from: TVec, cell: number, reach: number, open: (at: TVec) => boolean, done: (at: TVec) => boolean): TNullable<TVec[]> {
  const most = Math.floor(reach / cell);
  const span = most * 2 + 1;
  const start = most * span + most;
  const cameFrom = new Map<number, number>([[start, start]]);
  const fits = new Map<number, boolean>();
  const at = (index: number): TVec => ({ x: from.x + (index % span - most) * cell, y: from.y + (Math.floor(index / span) - most) * cell });
  const isOpen = (column: number, row: number): boolean => {
    if (column < 0 || row < 0 || column >= span || row >= span) {
      return false;
    }

    const index = row * span + column;
    const known = fits.get(index) ?? open(at(index));

    fits.set(index, known);

    return known;
  };

  // The queue grows as it's read, so cells are visited nearest first.
  const queue = [start];

  for (const index of queue) {
    const column = index % span;
    const row = Math.floor(index / span);

    for (const [dx, dy] of WAYS) {
      const next = (row + dy) * span + column + dx;

      if (!isOpen(column + dx, row + dy) || cameFrom.has(next) || (dx !== 0 && dy !== 0 && !(isOpen(column + dx, row) && isOpen(column, row + dy)))) {
        continue;
      }

      cameFrom.set(next, index);

      if (done(at(next))) {
        return turns(next, cameFrom).map(at);
      }

      queue.push(next);
    }
  }

  return null;
}

/**
 * Follows a way back from its end to where it started, keeping only the cells it turns at.
 *
 * @param end The last cell
 * @param cameFrom The cell each was reached from; the first, from itself
 * @returns The cells it turns at and the last, in the order they're walked
 */
function turns(end: number, cameFrom: ReadonlyMap<number, number>): number[] {
  const kept = [end];
  let next = end;
  let index = cameFrom.get(end);

  while (isDefined(index) && cameFrom.get(index) !== index) {
    const before = cameFrom.get(index) ?? index;

    if (next - index !== index - before) {
      kept.unshift(index);
    }

    next = index;
    index = before;
  }

  return kept;
}
