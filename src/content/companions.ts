import type { TRegen } from "../core/health";

import { t } from "../core/words";



/**
 * The companions a player can unlock.
 */
export type TCompanionId = "pug";

/**
 * How a companion's bite lands.
 */
export interface TCompanionBite {
  /** How near a zombie has to be to its owner for it to go after it */
  readonly guard: number;
  /** How near it gets before it bites */
  readonly reach: number;
  /** The damage, as a share of a walker's health this round */
  readonly damage: number;
  /** Seconds between bites */
  readonly cooldown: number;
  /** Seconds a zombie it can hold stands still, and the heaviest it can hold */
  readonly hold: number;
  readonly heaviest: number;
  /** Seconds a zombie it bit turns on it, and how far off it may get before that lets it be */
  readonly grudge: { readonly seconds: number; readonly reach: number };
}

/**
 * A companion: it comes along on every run once unlocked, brings its owner what zombies drop and
 * bites those that get close. What would hurt its owner hurts it too, and it falls once it's had too much, till the
 * next round starts.
 */
export interface TCompanion {
  readonly name: string;
  readonly description: string;
  /** The body it slides past walls and props with */
  readonly radius: number;
  /** How near its owner it settles, and how far they get before it comes along again */
  readonly heel: { readonly near: number; readonly far: number };
  /** How far from its owner it goes for what lies about */
  readonly fetch: number;
  /** How far behind it can fall before it turns up at its owner's side */
  readonly lost: number;
  /** Its slowest and fastest pace: it hurries the farther it has to go */
  readonly pace: { readonly trot: number; readonly run: number };
  readonly bite: TCompanionBite;
  /** How much it takes, and how that comes back on its own once it's let be */
  readonly health: number;
  readonly regen: TRegen;
  /** The shares of its health under which it stays out of trouble, and from which it's back at it */
  readonly wary: { readonly from: number; readonly to: number };
}

/**
 * Every companion, by id.
 */
export const COMPANIONS: Readonly<Record<TCompanionId, TCompanion>> = {
  pug: {
    name: t("Biscuit"),
    description: t("A pug that fetches coins and drops, and bites zombies close to you"),
    radius: 5,
    heel: { near: 30, far: 46 },
    fetch: 190,
    lost: 420,
    pace: { trot: 70, run: 235 },
    bite: { guard: 62, reach: 15, damage: 0.35, cooldown: 2.4, hold: 0.7, heaviest: 1.3, grudge: { seconds: 1.6, reach: 70 } },
    health: 60,
    regen: { delay: 4, rate: 0.08, cap: 1 },
    wary: { from: 0.4, to: 0.75 },
  },
};
