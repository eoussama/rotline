import type { TVec } from "../core/vec";

import { clampLength, length, normalize, scale, sub, ZERO } from "../core/vec";



/**
 * Builds a movement vector from four held directions. Opposite keys cancel out, and diagonals
 * are as fast as straight moves.
 *
 * @param up Whether up is held
 * @param down Whether down is held
 * @param left Whether left is held
 * @param right Whether right is held
 * @returns A vector of length 0 or 1
 */
export function moveFromKeys(up: boolean, down: boolean, left: boolean, right: boolean): TVec {
  return normalize({ x: Number(right) - Number(left), y: Number(down) - Number(up) });
}

/**
 * Applies a radial deadzone to an analog stick, rescaling what is left to the full 0–1 range,
 * so small drift is ignored and full tilt reaches full speed.
 *
 * @param stick The raw stick position, each axis from -1 to 1
 * @param inner Tilt below this is ignored
 * @param outer Tilt above this counts as full
 * @returns The adjusted stick, at most length 1
 */
export function applyDeadzone(stick: TVec, inner = 0.2, outer = 0.95): TVec {
  const tilt = length(stick);

  if (tilt <= inner) {
    return ZERO;
  }

  const strength = Math.min(1, (tilt - inner) / (outer - inner));

  return scale(normalize(stick), strength);
}

/**
 * Turns a touch drag into a virtual stick position.
 *
 * @param origin Where the touch started
 * @param current Where the touch is now
 * @param radius How far the drag goes for full tilt
 * @returns The stick, at most length 1
 */
export function dragToStick(origin: TVec, current: TVec, radius: number): TVec {
  return scale(clampLength(sub(current, origin), radius), 1 / radius);
}
