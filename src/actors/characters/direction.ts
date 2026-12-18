/**
 * The way a character faces. Characters move along one axis at a time.
 */
export type TDirection = "up" | "right" | "down" | "left";

/**
 * Every direction, in a fixed order.
 */
export const DIRECTIONS: readonly TDirection[] = ["up", "right", "down", "left"];

/**
 * One unit of movement per direction, in screen space, where y grows downward.
 */
export const DIRECTION_STEP: Readonly<Record<TDirection, { readonly x: number; readonly y: number }>> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
