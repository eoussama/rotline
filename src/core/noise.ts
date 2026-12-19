import { diceFor } from "./seed";



/**
 * Eases a step between two lattice points, so the noise has no creases where they meet.
 *
 * @param t How far along, from 0 to 1
 * @returns The eased value, from 0 to 1
 */
function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Smooth seeded noise over a plane: a value from 0 to 1 rolled at every whole point, blended
 * smoothly between them, so nearby points get nearby values and far ones unrelated values. The same
 * seed and point always give the same value.
 *
 * @param seed The run's seed
 * @param salt Tells this noise apart from others on the same seed
 * @param x Across, in the noise's own units: whole points are one feature apart
 * @param y Down, in the same units
 * @returns The value, from 0 to 1
 */
export function valueNoise(seed: number, salt: number, x: number, y: number): number {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const at = (dx: number, dy: number): number => diceFor(seed, salt, left + dx, top + dy)();
  const across = smoothstep(x - left);
  const down = smoothstep(y - top);
  const upper = at(0, 0) + (at(1, 0) - at(0, 0)) * across;
  const lower = at(0, 1) + (at(1, 1) - at(0, 1)) * across;

  return upper + (lower - upper) * down;
}
