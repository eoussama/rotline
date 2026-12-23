import type { TNullable } from "@eoussama/core";
import type { TBox, TVec } from "./vec";

import { inBox } from "./vec";



/**
 * How many ways out from a light its shade is measured.
 */
export const RAYS = 64;

/**
 * How finely a light feels its way out for walls, in world units, and the most steps it takes, so a
 * far-reaching one costs no more than a muzzle flash.
 */
const STEP = 6;
const MOST_STEPS = 32;

/**
 * What a light meets at a point: open ground; something solid; or ground a tall prop is drawn over, behind
 * it, where light would show on the prop's top instead.
 */
export type TShade = "open" | "solid" | "hidden";

/**
 * How far a light may start inside a wall and still come out of it, in world units, such as a gun held
 * up against one.
 */
const GRACE = 14;

/**
 * Checks whether a light reaches a point before a wall stops it.
 *
 * @param walls How far it shines each way, as {@link castLight} finds
 * @param away The point, from the light
 * @returns Whether it does
 */
export function litAt(walls: Float32Array, away: TVec): boolean {
  const ray = Math.round((Math.atan2(away.y, away.x) / (Math.PI * 2)) * RAYS);

  return Math.hypot(away.x, away.y) <= (walls[(ray + RAYS) % RAYS] ?? 0);
}

/**
 * Finds how far a light shines each way before a wall stops it. One lit behind a tall prop shines out from
 * there.
 *
 * @param at Where the light is
 * @param reach How far it shines with nothing in the way
 * @param shade What it meets at a point
 * @param within The base of what it burns in, such as a car on fire, which doesn't stop it
 * @returns The distance along each of {@link RAYS} ways, the first to the right and the rest turning
 * toward down, each no farther than its reach
 */
export function castLight(at: TVec, reach: number, shade: (point: TVec) => TShade, within: TNullable<TBox> = null): Float32Array {
  const step = Math.max(STEP, reach / MOST_STEPS);

  return Float32Array.from({ length: RAYS }, (_, ray) => {
    const angle = (ray / RAYS) * Math.PI * 2;
    const way = { x: Math.cos(angle), y: Math.sin(angle) };
    const spot = (far: number): TVec => ({ x: at.x + way.x * far, y: at.y + way.y * far });
    let out = false;

    for (let far = 0; far < reach; far += step) {
      if (within && inBox(spot(far), within)) {
        continue;
      }

      const met = shade(spot(far));

      if (met === "open") {
        out = true;
      }
      else if (out || (met === "solid" && far > GRACE)) {
        // Closer in on where it starts.
        return Math.max(0, shade(spot(far - step / 2)) === "open" ? far - step * 0.25 : far - step * 0.75);
      }
    }

    return reach;
  });
}
