import type { TVec } from "../../core/vec";



/**
 * The way a character's sprite faces. The placeholder sprite sheet has four.
 */
export type TDirection = "up" | "right" | "down" | "left";

/**
 * Every direction, in a fixed order.
 */
export const DIRECTIONS: readonly TDirection[] = ["up", "right", "down", "left"];

/**
 * Picks the sprite direction closest to a vector, in screen space where y grows downward.
 * Exact diagonals favor the horizontal direction.
 *
 * @param vector The way the character looks or moves
 * @param fallback The direction to keep when the vector is zero
 * @returns The closest direction
 */
export function directionOf(vector: TVec, fallback: TDirection): TDirection {
  if (vector.x === 0 && vector.y === 0) {
    return fallback;
  }

  if (Math.abs(vector.x) >= Math.abs(vector.y)) {
    return vector.x > 0 ? "right" : "left";
  }

  return vector.y > 0 ? "down" : "up";
}
