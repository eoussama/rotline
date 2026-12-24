import type { TBurn } from "../core/burn";
import type { TSurvivorId } from "./survivors";
import type { TBlast } from "./weapons";
import { t } from "../core/words";



/**
 * What a survivor's ability does at a rank of theirs. Damage is a share of a walker's health this
 * round, so an ability holds up however late the round.
 */
export type TAbilityEffect
  /** Every gun refilled, then shots that cost no ammo for a while */
  = | { readonly kind: "supply"; readonly seconds: number }
  /** The world slows while the survivor doesn't */
    | { readonly kind: "slow"; readonly seconds: number; readonly speed: number }
  /** Blows that land harder and heal, while nothing can throw them off */
    | { readonly kind: "rampage"; readonly seconds: number; readonly melee: number; readonly guard: number; readonly heal: number; readonly haste: number }
  /** Rings of bullets fired every way */
    | { readonly kind: "ring"; readonly rings: number; readonly bullets: number; readonly damage: number; readonly gap: number }
  /** Health back, and a while when nothing touches them */
    | { readonly kind: "heal"; readonly share: number; readonly guard: number; readonly radius: number; readonly push: number }
  /** A wall of flame that rolls out from them */
    | { readonly kind: "fire"; readonly radius: number; readonly damage: number; readonly burn: TBurn; readonly push: number }
  /** Shells called down on the crowd */
    | { readonly kind: "shells"; readonly count: number; readonly gap: number; readonly reach: number; readonly blast: TBlast }
  /** A chord that stops zombies in their tracks */
    | { readonly kind: "stun"; readonly radius: number; readonly seconds: number; readonly damage: number; readonly push: number };

/**
 * A survivor's ability: what it's called, what it does, its color, how many kills charge it, and
 * what it does at each rank.
 */
export interface TAbilitySpec {
  readonly name: string;
  readonly description: string;
  readonly color: string;
  /** The kills that charge it in the first round, tough zombies counting for more */
  readonly kills: number;
  readonly ranks: readonly TAbilityEffect[];
}

/**
 * How many more kills charge an ability each round, as the crowds grow.
 */
export const CHARGE_PER_ROUND = 1.6;

/**
 * Builds an ability's five ranks from its numbers at the first and the last, evenly between.
 *
 * @param build Builds a rank's effect from a number read between two others
 * @returns The ranks
 */
function fiveRanks(build: (between: (first: number, last: number) => number) => TAbilityEffect): TAbilityEffect[] {
  return Array.from({ length: 5 }, (_, rank) => build((first, last) => first + ((last - first) * rank) / 4));
}

/**
 * Every survivor's ability.
 */
export const ABILITIES: Readonly<Record<TSurvivorId, TAbilitySpec>> = {
  sam: {
    name: t("Supply drop"),
    description: t("Refills every gun, then fires without spending ammo"),
    color: "#ffd84a",
    kills: 26,
    ranks: fiveRanks(between => ({ kind: "supply", seconds: between(7, 13) })),
  },
  lis: {
    name: t("Bullet time"),
    description: t("The world slows to a crawl while you don't"),
    color: "#8dff6a",
    kills: 28,
    ranks: fiveRanks(between => ({ kind: "slow", seconds: between(4.5, 8), speed: between(0.35, 0.25) })),
  },
  matt: {
    name: t("Rampage"),
    description: t("Blows land far harder and heal, and nothing touches you at first"),
    color: "#e0443a",
    kills: 26,
    ranks: fiveRanks(between => ({ kind: "rampage", seconds: between(7, 12), melee: between(3, 6), guard: between(2, 4), heal: between(4, 10), haste: between(1.25, 1.45) })),
  },
  shaun: {
    name: t("Bullet ring"),
    description: t("Fires rings of bullets every way at once"),
    color: "#ff8a3d",
    kills: 24,
    ranks: fiveRanks(between => ({ kind: "ring", rings: Math.round(between(3, 7)), bullets: Math.round(between(28, 40)), damage: between(0.9, 1.6), gap: 0.16 })),
  },
  nia: {
    name: t("Field surgery"),
    description: t("Heals in an instant, throws zombies back, and nothing touches you for a while"),
    color: "#6fe08a",
    kills: 28,
    ranks: fiveRanks(between => ({ kind: "heal", share: between(0.6, 1), guard: between(2.5, 5), radius: between(120, 190), push: 800 })),
  },
  boone: {
    name: t("Backdraft"),
    description: t("A wall of flame rolls out and sets everything alight"),
    color: "#ff7a2a",
    kills: 28,
    ranks: fiveRanks(between => ({ kind: "fire", radius: between(170, 260), damage: between(0.8, 1.6), burn: { seconds: between(4, 7), perSecond: between(0.4, 0.9) }, push: 620 })),
  },
  rook: {
    name: t("Fire mission"),
    description: t("Calls a rain of mortar shells down on the crowd"),
    color: "#a8c25a",
    kills: 32,
    ranks: fiveRanks(between => ({ kind: "shells", count: Math.round(between(9, 20)), gap: between(0.24, 0.16), reach: 280, blast: { radius: between(52, 74), damage: between(2, 3.6), playerDamage: 0, rivalDamage: 24 } })),
  },
  vex: {
    name: t("Power chord"),
    description: t("A wall of noise stuns every zombie in earshot"),
    color: "#ff4fa3",
    kills: 28,
    ranks: fiveRanks(between => ({ kind: "stun", radius: between(210, 330), seconds: between(3, 6), damage: between(0.5, 1.4), push: 420 })),
  },
};
