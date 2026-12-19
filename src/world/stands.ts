import type { TGunId, TMeleeId } from "../content/weapons";
import type { TTile } from "../core/grid";
import type { TRandom } from "../core/random";
import type { FragmentBuilder } from "./builder";

import { pickOne } from "../core/random";



/**
 * Guns that may hang on a generated stand, from the ring each first shows in.
 */
const GUNS_BY_RING: readonly (readonly [number, TGunId])[] = [[2, "smg"], [2, "shotgun"], [3, "rifle"]];

/**
 * Blades that may hang on a generated stand, anywhere.
 */
const BLADES: readonly TMeleeId[] = ["bat", "spear", "axe"];

/**
 * How likely a generated stand holds a gun rather than a blade, where guns hang.
 */
const GUN_CHANCE = 0.6;

/**
 * Hangs a weapon stand on a wall: a gun now and then, farther out, or a blade.
 *
 * @param builder The fragment
 * @param wall The wall tile it hangs on
 * @param ring How far out it is
 * @param random The dice
 */
export function hangStand(builder: FragmentBuilder, wall: TTile, ring: number, random: TRandom): void {
  const guns = GUNS_BY_RING.filter(([from]) => ring >= from).map(([, gun]) => gun);

  if (random() < GUN_CHANCE && guns.length > 0) {
    builder.gun(pickOne(guns, random) ?? "smg", wall);
  }
  else {
    builder.melee(pickOne(BLADES, random) ?? "bat", wall);
  }
}
