import type { TExplosive } from "../content/explosives";
import type { TGunId, TMeleeId, TUpgradeId } from "../content/weapons";
import type { TLoadout } from "./loadout";
import type { TRandom } from "./random";
import type { TScore } from "./scoring";
import type { TOffer } from "./stations";

import { EXPLOSIVES } from "../content/explosives";
import { GUNS, MELEE, UPGRADES } from "../content/weapons";
import { activeGun, stockExplosive, takeGun, upgradeActiveGun } from "./loadout";
import { pickOne } from "./random";



/**
 * What the mystery box hands out: a gun that may come already upgraded, a melee weapon no wall
 * sells, or a full load of grenades or sensor bombs.
 */
export type TBoxPrize
  = | { readonly kind: "gun"; readonly gun: TGunId; readonly upgrades: readonly TUpgradeId[] }
    | { readonly kind: "melee"; readonly melee: TMeleeId }
    | { readonly kind: "explosive"; readonly explosive: TExplosive };

/**
 * What a roll of the box costs in round 1, and how much more each round after: its guns come
 * better upgraded the later the round, so its price keeps pace.
 */
export const BOX_PRICE = { first: 950, perRound: 50 } as const;

/**
 * How upgraded a gun from the box comes: the fewest upgrades in round 1, one more every few
 * rounds, and sometimes one more again.
 */
const PRIZE_UPGRADES = { least: 1, everyRounds: 5, spare: 1 } as const;

/**
 * Gets what a roll of the box costs in a round.
 *
 * @param round The round
 * @returns The price
 */
export function boxPrice(round: number): number {
  return BOX_PRICE.first + BOX_PRICE.perRound * Math.max(0, round - 1);
}

/**
 * Rolls the upgrades a gun from the box comes with: as many as the round brings, any the gun can
 * take, a rank at a time, never past a rank's cap.
 *
 * @param gun The gun
 * @param round The round
 * @param random The random generator
 * @returns The upgrades
 */
export function prizeUpgrades(gun: TGunId, round: number, random: TRandom): TUpgradeId[] {
  const { least, everyRounds, spare } = PRIZE_UPGRADES;
  const count = least + Math.floor((Math.max(1, round) - 1) / everyRounds) + Math.floor(random() * (spare + 1));
  const picked: TUpgradeId[] = [];

  for (let index = 0; index < count; index++) {
    const open = GUNS[gun].upgrades.filter((upgrade) => {
      const { cap } = UPGRADES[upgrade];

      return cap === null || picked.filter(taken => taken === upgrade).length < cap;
    });
    const pick = pickOne(open, random);

    if (pick) {
      picked.push(pick);
    }
  }

  return picked;
}

/**
 * How likely a roll is to land on a melee weapon rather than a gun.
 */
const MELEE_CHANCE = 0.3;

/**
 * How likely a roll is to land on a load of explosives the player isn't full of, before anything
 * else.
 */
const EXPLOSIVE_CHANCE = 0.2;

/**
 * The box moves somewhere else after this many rolls, give or take.
 */
const USES_BEFORE_MOVING = { least: 3, most: 6 } as const;

/**
 * Rolls the box: a full load of grenades or sensor bombs the player isn't full of, any gun but the
 * one in hand, already upgraded as far as the round brings, or a box-only melee weapon the player
 * doesn't carry.
 *
 * @param loadout What the player carries
 * @param random The random generator
 * @param round The round, which upgrades its guns further the later it is
 * @returns The prize
 */
export function rollPrize(loadout: TLoadout, random: TRandom, round = 1): TBoxPrize {
  const melee = Object.values(MELEE).filter(spec => spec.boxOnly && spec.id !== loadout.melee);
  const guns = Object.values(GUNS).filter(spec => spec.id !== activeGun(loadout).id);
  const explosives = (Object.keys(EXPLOSIVES) as TExplosive[]).filter(kind => loadout.explosives[kind] < EXPLOSIVES[kind].most);

  if (explosives.length > 0 && random() < EXPLOSIVE_CHANCE) {
    const pick = pickOne(explosives, random);

    if (pick) {
      return { kind: "explosive", explosive: pick };
    }
  }

  if (melee.length > 0 && random() < MELEE_CHANCE) {
    const pick = pickOne(melee, random) ?? melee[0];

    if (pick) {
      return { kind: "melee", melee: pick.id };
    }
  }

  const gun = pickOne(guns, random) ?? GUNS.pistol;

  return { kind: "gun", gun: gun.id, upgrades: prizeUpgrades(gun.id, round, random) };
}

/**
 * Takes a prize from the box into the loadout. A gun goes into hand like one bought from a wall,
 * with its upgrades already on; a melee weapon replaces the one carried; explosives fill the
 * player up on them.
 *
 * @param loadout The loadout
 * @param prize The prize
 * @returns The new loadout
 */
export function takePrize(loadout: TLoadout, prize: TBoxPrize): TLoadout {
  switch (prize.kind) {
    case "melee":
      return { ...loadout, melee: prize.melee };

    case "explosive":
      return stockExplosive(loadout, prize.explosive, EXPLOSIVES[prize.explosive].most);

    case "gun":
      return prize.upgrades.reduce(upgradeActiveGun, takeGun(loadout, prize.gun));
  }
}

/**
 * Names a prize, for the prompt.
 *
 * @param prize The prize
 * @returns Its name, such as "Shotgun +2" or "Grenades"
 */
export function prizeName(prize: TBoxPrize): string {
  switch (prize.kind) {
    case "melee":
      return MELEE[prize.melee].name;

    case "explosive":
      return EXPLOSIVES[prize.explosive].plural.toLowerCase();

    case "gun":
      return `${GUNS[prize.gun].name} +${prize.upgrades.length}`;
  }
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
 * Gets what the box offers: a roll for the round's price.
 *
 * @param score The run's score, which pays for it
 * @param round The round
 * @returns The offer
 */
export function boxOffer(score: TScore, round = 1): TOffer {
  const price = boxPrice(round);

  return { action: "rollBox", label: "Roll the mystery box", price, scoreGate: 0, blocked: score.score < price ? "points" : null };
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
