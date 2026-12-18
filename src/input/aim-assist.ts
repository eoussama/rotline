import type { TNullable } from "@eoussama/core";
import type { TVec } from "../core/vec";
import { isDefined } from "@eoussama/core";

import { dot, length, normalize, sub } from "../core/vec";



/**
 * Nudges an aim direction onto the nearest target inside a narrow cone, for touch screens where
 * precise aiming is hard. Aim that points at nothing in range is kept as is.
 *
 * @param origin Where the shot comes from
 * @param aim The aim direction
 * @param targets The positions that can be aimed at
 * @param maxAngle The widest correction, in radians
 * @param maxDistance The farthest target that attracts aim
 * @returns A unit aim direction
 */
export function assistAim(origin: TVec, aim: TVec, targets: Iterable<TVec>, maxAngle: number, maxDistance: number): TVec {
  const direction = normalize(aim);
  const minCos = Math.cos(maxAngle);
  let best: TNullable<TVec> = null;
  let bestCos = minCos;

  for (const target of targets) {
    const offset = sub(target, origin);
    const distance = length(offset);

    if (distance === 0 || distance > maxDistance) {
      continue;
    }

    const cos = dot(direction, offset) / distance;

    if (cos > bestCos) {
      bestCos = cos;
      best = offset;
    }
  }

  return isDefined(best) ? normalize(best) : direction;
}
