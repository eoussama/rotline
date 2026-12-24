/**
 * How long the world has moved for, in milliseconds: the clock every effect drawn by a shader runs on,
 * such as fire licking and water lapping. It stops whenever the world does, so nothing goes on moving
 * behind a menu.
 */
let time = 0;

/**
 * Moves the world's clock on.
 *
 * @param seconds The time passed
 */
export function passWorldTime(seconds: number): void {
  time += seconds * 1000;
}

/**
 * Gets the world's clock.
 *
 * @returns The time, in milliseconds
 */
export function worldTime(): number {
  return time;
}
