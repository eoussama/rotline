import type { TExplosive } from "../content/explosives";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TStock } from "../core/armory";
import type { TTile } from "../core/grid";
import type { TRandom } from "../core/random";
import type { FragmentBuilder } from "./builder";

import { EXPLOSIVE_KINDS } from "../content/explosives";
import { FULL_STOCK, inStock, isFresh } from "../core/armory";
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
  [2, "burstRifle"],
  [3, "rifle"],
  [3, "nailGun"],
  [3, "crossbow"],
  [3, "sweeper"],
  [3, "sniper"],
  [4, "machineGun"],
  [4, "launcher"],
  [4, "ripper"],
  [4, "cryoGun"],
  [5, "rocketLauncher"],
  [5, "minigun"],
];

/**
 * Lists the guns stands sell from a ring on that a run can bring.
 *
 * @param stock What it can bring
 * @param ring How far out the stand is, as far as can be when left out
 * @returns The guns, those that show first in front
 */
export function standGuns(stock: TStock, ring = Infinity): TGunId[] {
  return GUNS_BY_RING.filter(([from, gun]) => ring >= from && inStock(stock, "gun", gun)).map(([, gun]) => gun);
}

/**
 * Blades that may hang on a generated stand, anywhere.
 */
export const STAND_BLADES: readonly TMeleeId[] = ["bat", "spear", "axe", "machete", "sledge"];

/**
 * Whether a stand's pick is an explosive rather than a blade.
 *
 * @param pick What hangs on it
 * @returns Whether it's an explosive
 */
function isExplosive(pick: TMeleeId | TExplosive): pick is TExplosive {
  return (EXPLOSIVE_KINDS as readonly string[]).includes(pick);
}

/**
 * How likely a generated stand holds a gun rather than a blade, where guns hang.
 */
const GUN_CHANCE = 0.6;

/**
 * How likely a generated stand holds a weapon the player just unlocked, when there is one.
 */
const NEW_CHANCE = 0.5;

/**
 * Hangs a weapon stand on a wall: a gun now and then, farther out, or else a blade, grenades or
 * sensor bombs; or the pistol, for its ammo, with nothing else unlocked. While the player has a weapon unlocked since their last run, it hangs on many of
 * them, however near.
 *
 * @param builder The fragment
 * @param wall The wall tile it hangs on
 * @param ring How far out it is
 * @param random The dice
 * @param stock What the player's runs can bring, everything when left out
 */
export function hangStand(builder: FragmentBuilder, wall: TTile, ring: number, random: TRandom, stock: TStock = FULL_STOCK): void {
  const newGuns = standGuns(stock).filter(gun => isFresh(stock, "gun", gun));
  const newBlades = STAND_BLADES.filter(blade => isFresh(stock, "melee", blade));

  if (newGuns.length + newBlades.length > 0 && random() < NEW_CHANCE) {
    const index = Math.floor(random() * (newGuns.length + newBlades.length));
    const gun = newGuns[index];

    if (gun) {
      builder.gun(gun, wall);
    }
    else {
      builder.melee(newBlades[index - newGuns.length] ?? "bat", wall);
    }

    return;
  }

  const guns = standGuns(stock, ring);
  const others: readonly (TMeleeId | TExplosive)[] = [...STAND_BLADES.filter(blade => inStock(stock, "melee", blade)), ...EXPLOSIVE_KINDS.filter(kind => inStock(stock, "explosive", kind))];
  const pick = random() < GUN_CHANCE && guns.length > 0 ? null : pickOne(others, random);

  if (!pick) {
    builder.gun(pickOne(guns, random) ?? "pistol", wall);
  }
  else if (isExplosive(pick)) {
    builder.explosive(pick, wall);
  }
  else {
    builder.melee(pick, wall);
  }
}
