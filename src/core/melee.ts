import type { TVec } from "./vec";

import { distance, dot, normalize, sub } from "./vec";



/**
 * Checks whether a swing reaches a target: close enough, and inside the arc around the aim.
 *
 * @param origin Where the swing comes from
 * @param aim The direction of the swing
 * @param target The target's position
 * @param reach How far the swing reaches
 * @param arc How wide the swing sweeps, in radians, centered on the aim
 * @returns Whether the target is hit
 */
export function inSwing(origin: TVec, aim: TVec, target: TVec, reach: number, arc: number): boolean {
  const gap = distance(origin, target);

  if (gap > reach) {
    return false;
  }

  // A target overlapping the origin is always hit.
  return gap === 0 || dot(normalize(aim), normalize(sub(target, origin))) >= Math.cos(arc / 2);
}
