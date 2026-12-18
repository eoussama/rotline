import type { TDirection } from "./direction";



/**
 * The layout of a character sprite sheet: one row per direction, three walk frames per row,
 * the middle frame doubling as the idle pose.
 */
export const SPRITE_LAYOUT = {
  columns: 3,
  rows: 4,
  frameWidth: 16,
  frameHeight: 16,
  frameDurationMs: 130,
} as const;

/**
 * The sheet row of each direction.
 */
const ROW: Readonly<Record<TDirection, number>> = {
  down: 0,
  up: 1,
  left: 2,
  right: 3,
};

/**
 * Gets the sprite indices of the walk animation for a direction.
 *
 * @param direction The direction walked
 * @returns The sprite indices, in playing order
 */
export function walkFrames(direction: TDirection): number[] {
  const first = ROW[direction] * SPRITE_LAYOUT.columns;

  return Array.from({ length: SPRITE_LAYOUT.columns }, (_, offset) => first + offset);
}

/**
 * Gets the sprite index of the idle pose for a direction.
 *
 * @param direction The direction faced
 * @returns The sprite index
 */
export function idleFrame(direction: TDirection): number {
  return ROW[direction] * SPRITE_LAYOUT.columns + 1;
}
