/**
 * Checks whether the screen is driven by touch, such as a phone's or a tablet's.
 *
 * @returns Whether it is
 */
export function touchScreen(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}
