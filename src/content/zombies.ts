import type { TNullable } from "@eoussama/core";
import type { TMoveSet } from "../core/powers";



/**
 * Every kind of zombie. Hounds and the boss only come in their special rounds.
 */
export type TZombieKind = "walker" | "runner" | "crawler" | "bloater" | "brute" | "hound" | "boss";

/**
 * What makes a kind of zombie different. Health, speed and damage multiply the round's values,
 * so every kind toughens as the rounds go on.
 */
export interface TZombieSpec {
  readonly kind: TZombieKind;
  readonly name: string;
  /** Multiplies the round's zombie health */
  readonly health: number;
  /** Multiplies the round's walking speed */
  readonly speed: number;
  /** Multiplies a zombie's hit on the player */
  readonly damage: number;
  /** Body radius for crowding and walls, in world units */
  readonly radius: number;
  /** How far from its drawn body's middle bullets still hit it */
  readonly hitRadius: number;
  /** Multiplies the points a kill earns */
  readonly points: number;
  /** The first regular round it appears in, or `null` for one that only comes in special rounds */
  readonly firstRound: TNullable<number>;
  /** How often it's picked among the kinds a round allows */
  readonly weight: number;
  /** Multiplies damage from in front of it, or 1 for no armor */
  readonly frontArmor: number;
  /** How hard it is to shove: 1 for a walker, more for heavier zombies */
  readonly mass: number;
  /** Its special attacks, if any */
  readonly moves: TMoveSet;
}

/**
 * A brute's charge: a short warning, then a dash at the player it can see.
 */
const BRUTE_CHARGE = { range: 220, minRange: 60, windup: 0.8, duration: 0.9, recover: 0.9, cooldown: 3.5 } as const;

/**
 * Every kind of zombie, from the baseline walker up.
 */
export const ZOMBIES: Readonly<Record<TZombieKind, TZombieSpec>> = {
  walker: { kind: "walker", name: "Walker", health: 1, speed: 1, damage: 1, radius: 9, hitRadius: 13, points: 1, firstRound: 1, weight: 10, frontArmor: 1, mass: 1, moves: {} },
  runner: { kind: "runner", name: "Runner", health: 0.6, speed: 1.75, damage: 0.8, radius: 8, hitRadius: 11, points: 1.2, firstRound: 3, weight: 4, frontArmor: 1, mass: 0.8, moves: {} },
  crawler: { kind: "crawler", name: "Crawler", health: 0.8, speed: 0.75, damage: 0.8, radius: 8, hitRadius: 9, points: 1.3, firstRound: 4, weight: 3, frontArmor: 1, mass: 1.3, moves: {} },
  bloater: { kind: "bloater", name: "Bloater", health: 2, speed: 0.75, damage: 1.2, radius: 11, hitRadius: 16, points: 1.5, firstRound: 5, weight: 2, frontArmor: 1, mass: 2.4, moves: {} },
  brute: { kind: "brute", name: "Brute", health: 6, speed: 0.85, damage: 2.5, radius: 13, hitRadius: 19, points: 4, firstRound: 7, weight: 1, frontArmor: 0.35, mass: 3.5, moves: { charge: BRUTE_CHARGE } },
  hound: { kind: "hound", name: "Hound", health: 0.7, speed: 2.1, damage: 0.6, radius: 8, hitRadius: 11, points: 1.2, firstRound: null, weight: 0, frontArmor: 1, mass: 0.6, moves: {} },
  boss: {
    kind: "boss",
    name: "Hulk",
    health: 40,
    speed: 0.8,
    damage: 4,
    radius: 22,
    hitRadius: 32,
    points: 50,
    firstRound: null,
    weight: 0,
    frontArmor: 0.5,
    mass: 10,
    moves: {
      charge: { range: 320, minRange: 100, windup: 1, duration: 1.1, recover: 1, cooldown: 3 },
      slam: { range: 70, minRange: 0, windup: 1.1, duration: 0, recover: 1.2, cooldown: 2.5 },
    },
  },
};
