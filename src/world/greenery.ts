import type { TTile } from "../core/grid";
import type { Land } from "./land";

import { START_CELL } from "./lattice";



/**
 * How overgrown a cell's pavement is at each corner, from 0, bare, to 1, all grass: top left, top
 * right, bottom left, bottom right.
 */
export type TOvergrowth = readonly [number, number, number, number];

/**
 * How green a place must be before grass breaks through its pavement, and before nothing else is
 * left of it, and how much being busy keeps it down.
 */
const GROWTH = { starts: 0.14, covers: 0.52, trodden: 0.45 } as const;

/**
 * Gets how overgrown a point of the town is.
 *
 * @param land The lay of the land
 * @param x Across, in cells from the start's crossing
 * @param y Down, in cells
 * @returns How overgrown it is, from 0 to 1
 */
function growthAt(land: Land, x: number, y: number): number {
  const { busy, green } = land.climate({ x, y });

  return Math.min(Math.max((green - busy * GROWTH.trodden - GROWTH.starts) / (GROWTH.covers - GROWTH.starts), 0), 1);
}

/**
 * Gets how overgrown a cell is at its corners. Cells sharing a corner agree on it, so grass runs on
 * from one into the next, thinning out toward the busy and the bare parts of town.
 *
 * @param land The lay of the land
 * @param cell The cell
 * @returns How overgrown each corner is
 */
export function overgrowthOf(land: Land, cell: TTile): TOvergrowth {
  // A cell's place is its middle's.
  const left = cell.x - START_CELL.x - 0.5;
  const top = cell.y - START_CELL.y - 0.5;

  return [growthAt(land, left, top), growthAt(land, left + 1, top), growthAt(land, left, top + 1), growthAt(land, left + 1, top + 1)];
}

/**
 * Gets how overgrown a cell is over all.
 *
 * @param growth How overgrown each corner is
 * @returns How overgrown it is, from 0 to 1
 */
export function meanGrowth(growth: TOvergrowth): number {
  return growth.reduce((sum, corner) => sum + corner, 0) / growth.length;
}
