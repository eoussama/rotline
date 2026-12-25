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
 * How far to either side of their feet anyone reaches, in world units: whoever stands beside something is drawn over
 * what they reach across of it.
 */
const REACH = 10;

/**
 * All that stands slanting, by its own number, and by where it is: there are cars all over a town.
 */
const slanting = new Map<number, TSlanting>();
const slantingAbout = new BoxIndex<TSlanting>(128);

/**
 * Something that stands still, such as a lamp post: what it's drawn with, and the ground it stands on.
 */
interface TStill {
  readonly view: { z: number };
  readonly ground: TBox;
}

/**
 * What stands still and could be hidden by something slanting that it stands in front of, by what it's drawn with, and
 * by where it is.
 */
const still = new Map<TStill["view"], TStill>();
const stillAbout = new BoxIndex<TStill>(128);

/**
 * How wide anything drawn in front of something slanting is at most, in world units: whoever stands in front of
 * something wider, off to one side, would be drawn behind it.
 */
const WIDEST = 64;

/**
 * Gets the draw order for whatever takes up some ground: as low as it stands, but never behind something slanting that
 * it stands in front of.
 *
 * @param ground The ground
 * @param slants What stands slanting about there
 * @returns Its z
 */
function depthBefore(ground: TBox, slants: readonly TSlanting[]): number {
  const { left, right, bottom } = ground;
  let depth = depthAt(bottom);

  for (const { slices, whole } of slants) {
    const within = (x: number): number => Math.max(whole.left + 1, Math.min(x, whole.right - 1));
    const front = slices.reduce((lowest, slice) => (within(right) >= slice.left && within(left) <= slice.right ? Math.max(lowest, slice.bottom) : lowest), whole.top);

    if (bottom >= front) {
      depth = Math.max(depth, depthAt(whole.bottom) + (bottom - whole.top) * IN_FRONT);
    }
  }

  return depth;
}

/**
 * Gets the draw order for someone standing at a point.
 *
 * @param at Where they stand
 * @returns Their z
 */
export function depthOf(at: TVec): number {
  return depthBefore({ left: at.x, top: at.y, right: at.x, bottom: at.y }, slantingAbout.at(at));
}

/**
 * Gets the draw order for something standing on some ground.
 *
 * @param ground The ground
 * @returns Its z
 */
export function depthOn(ground: TBox): number {
  return depthBefore(ground, ground.right - ground.left > WIDEST ? [] : slantingAbout.itemsNear(ground));
}

/**
 * Has something stand still somewhere, drawn in front of anything slanting it stands in front of, whichever of them came
 * there first. Or no longer, once it's lifted or gone.
 *
 * @param view What it's drawn with
 * @param ground The ground it stands on, or `null` once it doesn't
 */
export function stand(view: TStill["view"], ground: TNullable<TBox>): void {
  const before = still.get(view);

  if (before) {
    stillAbout.remove(before.ground);
    still.delete(view);
  }

  if (!ground) {
    return;
  }

  view.z = depthOn(ground);

  if (ground.right - ground.left <= WIDEST) {
    const stands = { view, ground };

    still.set(view, stands);
    stillAbout.add(ground, stands);
  }
}

/**
 * Has something stand slanting across the ground, or no longer. It's drawn as deep as its lowest corner, so whatever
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

  for (const stands of [before, slanting.get(id)]) {
    for (const { view, ground } of stands ? stillAbout.itemsNear(stands.about) : []) {
      view.z = depthOn(ground);
    }
  }
}

/**
 * Forgets all that stands slanting or still, for a fresh town.
 */
export function straighten(): void {
  slanting.clear();
  slantingAbout.clear();
  still.clear();
  stillAbout.clear();
}
