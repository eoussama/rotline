import type { TVec } from "./vec";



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
