/**
 * How visible a label over something usable is, by how far the player stands from it: fully
 * shown within `near`, hidden beyond `far`, and fading between, so the street stays clear.
 *
 * @param distance How far the player stands
 * @param near The distance it shows fully within
 * @param far The distance it hides beyond
 * @returns Its opacity, from 0 to 1
 */
export function revealOpacity(distance: number, near: number, far: number): number {
  return Math.min(Math.max((far - distance) / (far - near), 0), 1);
}
