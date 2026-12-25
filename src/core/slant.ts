import type { TVec } from "./vec";

import { shortestTurn } from "./vec";



/**
 * How steeply the town is looked down on, in degrees. Everything's drawn from there, and the sprite baker's camera
 * sits there.
 */
export const CAMERA_ELEVATION = 38;

/**
 * The share of its length something keeps on the screen as it points straight at the viewer or away: what's looked
 * at from a slant is squeezed from top to bottom.
 */
export const SLANT = Math.sin((CAMERA_ELEVATION * Math.PI) / 180);

/**
 * The share of its height something keeps on the screen as it stands up off the ground.
 */
export const UPRIGHT = Math.cos((CAMERA_ELEVATION * Math.PI) / 180);

/**
 * How much of the turn between two pictures of something a turned picture makes up for, as it points across the
 * screen and as it points up or down it, where its far end swings less than its near one.
 */
const TURNED = { across: 1, upright: 0.7 } as const;

/**
 * Finds how far to turn a picture of something on the screen, for what's in it to point another way over the ground.
 * It only holds up for a little: past that, more of one side would show, and less of another.
 *
 * @param drawn The way it points in the picture, over the ground, in radians
 * @param heading The way it's to point
 * @returns How far to turn it, in radians
 */
export function turnShown(drawn: number, heading: number): number {
  const [is, was] = [heading, drawn].map(way => Math.atan2(Math.sin(way) * SLANT, Math.cos(way))) as [number, number];

  return shortestTurn(is - was) * (TURNED.upright + (TURNED.across - TURNED.upright) * Math.cos(heading) ** 2);
}

/**
 * Picks which picture shows something best as it points some way, out of as many as there are of it evenly round over
 * the ground, the first pointing right, and how far to turn that on the screen to make up for what's between them.
 *
 * @param heading The way it points, over the ground, in radians
 * @param count How many pictures there are
 * @returns Which picture, the way what's in it points, and how far to turn it, in radians
 */
export function pictureFor(heading: number, count: number): { readonly index: number; readonly heading: number; readonly turn: number } {
  const step = (Math.PI * 2) / count;
  const nearest = Math.round(heading / step);
  const drawn = nearest * step;

  return { index: ((nearest % count) + count) % count, heading: drawn, turn: turnShown(drawn, heading) };
}

/**
 * Finds how far something goes over the ground, by how far it goes in the world as drawn. It matters for what turns
 * on the ground as a whole, such as a car, which looks shorter from the front than from its side.
 *
 * @param way How far, in world units
 * @returns How far over the ground
 */
export function toGround(way: TVec): TVec {
  return { x: way.x, y: way.y / SLANT };
}

/**
 * Finds how far something goes in the world as drawn, by how far it goes over the ground.
 *
 * @param way How far over the ground
 * @returns How far, in world units
 */
export function fromGround(way: TVec): TVec {
  return { x: way.x, y: way.y * SLANT };
}
