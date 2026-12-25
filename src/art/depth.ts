import type { TNullable } from "@eoussama/core";
import type { TBox, TVec } from "../core/vec";

import { BoxIndex } from "../core/box-index";
import { CELL_TILES } from "../core/grid";
import { boxAroundAll } from "../core/vec";
import { SETTINGS } from "../settings";
import { WORLD_CELLS } from "../world/lattice";



/**
 * How tall the world is, in world units: draw order is spread over all of it, wherever the town
 * has grown.
 */
const WORLD_HEIGHT = WORLD_CELLS * CELL_TILES * SETTINGS.tileSize;

/**
 * Things that stand in the world (characters, props) draw between the ground (below 0) and the
 * signs over them (z 7), ordered by how low on screen they stand: lower is closer to the camera.
 */
const STANDING = { from: 1, to: 6.9 } as const;

/**
 * Gets a draw order within a band, by how low on screen something stands: lower is closer to the
 * camera.
 *
 * @param y Where it stands, in world units from the top of the world
 * @param band The band's lowest and highest draw order
 * @param band.from Its lowest draw order, at the top of the world
 * @param band.to Its highest, at the bottom
 * @returns Its z
 */
export function depthWithin(y: number, band: { readonly from: number; readonly to: number }): number {
  return band.from + (Math.min(Math.max(y, 0), WORLD_HEIGHT) / WORLD_HEIGHT) * (band.to - band.from);
}

/**
 * Gets the draw order for something standing at a height in the world.
 *
 * @param y Where it stands, in world units from the top of the world
 * @returns Its z
 */
export function depthAt(y: number): number {
  return depthWithin(y, STANDING);
}

/**
 * How much nearer the viewer whoever stands in front of something slanting is drawn than it is, for each world unit
 * they stand lower: far less than anything else there is apart by.
 */
const IN_FRONT = 0.00001;

/**
 * What stands slanting across the ground, such as a car someone drove or left askew: the ground it takes up, as a stack
 * of slices, and all around it.
 */
interface TSlanting {
  readonly slices: readonly TBox[];
  readonly whole: TBox;
  /** Where whoever may be drawn nearer the viewer than it stands, by which it's filed */
  readonly about: TBox;
}

/**
 * How far to either side of where they stand anyone reaches, at most, in world units.
 */
const REACH = 32;

/**
 * All that stands slanting, by its own number, and by where it is: there are cars all over a town.
 */
const slanting = new Map<number, TSlanting>();
const slantingAbout = new BoxIndex<TSlanting>(128);

/**
 * Has something stand slanting across the ground, or no longer. It's drawn as deep as its lowest corner, so whoever
 * stands beside its far end, higher up the screen than that, would be drawn behind it.
 *
 * @param id Its own number
 * @param slices The ground it takes up, or `null` once it's gone
 */
export function slant(id: number, slices: TNullable<readonly TBox[]>): void {
  const before = slanting.get(id);

  if (before) {
    slantingAbout.remove(before.about);
    slanting.delete(id);
  }

  if (slices && slices.length > 1) {
    const whole = boxAroundAll(slices);
    const stands = { slices, whole, about: { ...whole, left: whole.left - REACH, right: whole.right + REACH } };

    slanting.set(id, stands);
    slantingAbout.add(stands.about, stands);
  }
}

/**
 * Forgets all that stands slanting, for a fresh town.
 */
export function straighten(): void {
  slanting.clear();
  slantingAbout.clear();
}

/**
 * Gets the draw order for someone standing at a point: as low as they stand, but never behind something slanting that
 * they stand in front of.
 *
 * @param at Where they stand
 * @param reach How far to either side of it they reach
 * @returns Their z
 */
export function depthOf(at: TVec, reach: number): number {
  let depth = depthAt(at.y);

  for (const { slices, whole } of slantingAbout.at(at)) {
    if (at.x < whole.left - reach || at.x > whole.right + reach) {
      continue;
    }

    const x = Math.max(whole.left + 1, Math.min(at.x, whole.right - 1));
    const front = slices.reduce((lowest, { left, right, bottom }) => (x >= left && x <= right ? Math.max(lowest, bottom) : lowest), whole.top);

    if (at.y >= front) {
      depth = Math.max(depth, depthAt(whole.bottom) + (at.y - whole.top) * IN_FRONT);
    }
  }

  return depth;
}
