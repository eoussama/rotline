import type { TExplosive } from "../content/explosives";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TTile } from "../core/grid";
import type { TRandom } from "../core/random";
import type { FragmentBuilder } from "./builder";

import { pickOne } from "../core/random";



/**
 * Guns that may hang on a generated stand, from the ring each first shows in. The flamethrower and
 * the rail gun hang on none: only the mystery box gives them.
 */
const GUNS_BY_RING: readonly (readonly [number, TGunId])[] = [
  [2, "smg"],
  [2, "shotgun"],
  [2, "revolver"],
  [2, "sawedOff"],
  [3, "rifle"],
  [3, "nailGun"],
  [3, "crossbow"],
  [4, "machineGun"],
  [4, "launcher"],
];

/**
 * Blades, grenades and sensor bombs that may hang on a generated stand, anywhere.
 */
const BLADES: readonly (TMeleeId | TExplosive)[] = ["bat", "spear", "axe", "grenade", "mine"];

/**
 * Whether a stand's pick is an explosive rather than a blade.
 *
 * @param pick What hangs on it
 * @returns Whether it's an explosive
 */
function isExplosive(pick: TMeleeId | TExplosive): pick is TExplosive {
  return pick === "grenade" || pick === "mine";
}

/**
 * How likely a generated stand holds a gun rather than a blade, where guns hang.
 */
const GUN_CHANCE = 0.6;

/**
 * Hangs a weapon stand on a wall: a gun now and then, farther out, or else a blade, grenades or
 * sensor bombs.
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
    const pick = pickOne(BLADES, random) ?? "bat";

    if (isExplosive(pick)) {
      builder.explosive(pick, wall);
    }
    else {
      builder.melee(pick, wall);
    }
  }
}
