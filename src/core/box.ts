import type { TGunId, TMeleeId, TUpgradeId } from "../content/weapons";
import type { TLoadout } from "./loadout";
import type { TRandom } from "./random";
import type { TScore } from "./scoring";
import type { TOffer } from "./stations";

import { GUNS, MELEE } from "../content/weapons";
import { activeGun, takeGun, upgradeActiveGun } from "./loadout";
import { pickDistinct, pickOne } from "./random";



/**
 * What the mystery box hands out: a gun that may come already upgraded, or a melee weapon no wall
 * sells.
 */
export type TBoxPrize
  = | { readonly kind: "gun"; readonly gun: TGunId; readonly upgrades: readonly TUpgradeId[] }
    | { readonly kind: "melee"; readonly melee: TMeleeId };

/**
 * What a roll of the box costs.
 */
export const BOX_PRICE = 950;

/**
 * How likely a roll is to land on a melee weapon rather than a gun.
 */
const MELEE_CHANCE = 0.3;

/**
 * The box moves somewhere else after this many rolls, give or take.
 */
const USES_BEFORE_MOVING = { least: 3, most: 6 } as const;

/**
 * Rolls the box: any gun but the one in hand, with one or two upgrades already on it, or a box-only
 * melee weapon the player doesn't carry.
 *
 * @param loadout What the player carries
 * @param random The random generator
 * @returns The prize
 */
export function rollPrize(loadout: TLoadout, random: TRandom): TBoxPrize {
  const melee = Object.values(MELEE).filter(spec => spec.boxOnly && spec.id !== loadout.melee);
  const guns = Object.values(GUNS).filter(spec => spec.id !== activeGun(loadout).id);

  if (melee.length > 0 && random() < MELEE_CHANCE) {
    const pick = pickOne(melee, random) ?? melee[0];

    if (pick) {
      return { kind: "melee", melee: pick.id };
    }
  }

  const gun = pickOne(guns, random) ?? GUNS.pistol;

  return { kind: "gun", gun: gun.id, upgrades: pickDistinct(gun.upgrades, 1 + Math.floor(random() * 2), random) };
}

/**
 * Takes a prize from the box into the loadout. A gun goes into hand like one bought from a wall,
 * with its upgrades already on; a melee weapon replaces the one carried.
 *
 * @param loadout The loadout
 * @param prize The prize
 * @returns The new loadout
 */
export function takePrize(loadout: TLoadout, prize: TBoxPrize): TLoadout {
  if (prize.kind === "melee") {
    return { ...loadout, melee: prize.melee };
  }

  return prize.upgrades.reduce(upgradeActiveGun, takeGun(loadout, prize.gun));
}

/**
 * Names a prize, for the prompt.
 *
 * @param prize The prize
 * @returns Its name, such as "Shotgun +2"
 */
export function prizeName(prize: TBoxPrize): string {
  return prize.kind === "melee" ? MELEE[prize.melee].name : `${GUNS[prize.gun].name} +${prize.upgrades.length}`;
}

/**
 * Rolls how many uses the box takes before it moves.
 *
 * @param random The random generator
 * @returns The number of uses
 */
export function usesBeforeMoving(random: TRandom): number {
  const { least, most } = USES_BEFORE_MOVING;

  return least + Math.floor(random() * (most - least + 1));
}

/**
 * Picks the box's next spot, never the one it leaves.
 *
 * @param spots How many spots the map has
 * @param current The spot it leaves
 * @param random The random generator
 * @returns The next spot's index
 */
export function nextSpot(spots: number, current: number, random: TRandom): number {
  if (spots < 2) {
    return current;
  }

  const step = 1 + Math.floor(random() * (spots - 1));

  return (current + step) % spots;
}

/**
 * Gets what the box offers: a roll for its price.
 *
 * @param score The run's score, which pays for it
 * @returns The offer
 */
export function boxOffer(score: TScore): TOffer {
  return { action: "rollBox", label: "Roll the mystery box", price: BOX_PRICE, scoreGate: 0, blocked: score.score < BOX_PRICE ? "points" : null };
}

/**
 * Finds which step a spinning reel is on, easing out: it runs through its first weapons fast and
 * crawls through its last.
 *
 * @param progress How far through the spin, from 0 to 1
 * @param steps How many weapons it passes in all
 * @returns The step, from 0 to the last
 */
export function reelStep(progress: number, steps: number): number {
  const eased = 1 - (1 - Math.min(1, Math.max(0, progress))) ** 3;

  return Math.min(steps - 1, Math.floor(eased * steps));
}
