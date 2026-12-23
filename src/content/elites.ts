import { t } from "../core/words";



/**
 * What makes an elite zombie stand out: each has one.
 */
export type TEliteKind = "armored" | "fast" | "explosive" | "splitting" | "bounty";

/**
 * An elite: what it's called, the color it glows in, and how it changes the zombie.
 */
export interface TEliteSpec {
  readonly name: string;
  /** The outline it glows in */
  readonly color: string;
  /** Multiplies its health */
  readonly health: number;
  /** Multiplies its walking speed */
  readonly speed: number;
  /** Multiplies the damage it takes */
  readonly armor: number;
  /** Multiplies the points a kill earns */
  readonly points: number;
}

/**
 * Every elite.
 */
export const ELITES: Readonly<Record<TEliteKind, TEliteSpec>> = {
  armored: { name: t("Armored"), color: "#9fb4c8", health: 2, speed: 0.9, armor: 0.5, points: 3 },
  fast: { name: t("Fast"), color: "#ffd84a", health: 1.6, speed: 1.6, armor: 1, points: 3 },
  // It bursts when it dies, so keep it at range.
  explosive: { name: t("Explosive"), color: "#ff6a2a", health: 1.6, speed: 1, armor: 1, points: 3 },
  // It splits in two when it dies.
  splitting: { name: t("Splitting"), color: "#c07cff", health: 1.6, speed: 1, armor: 1, points: 3 },
  // Never rolled: one zombie of a bounty round carries it, glowing gold, worth a fortune.
  bounty: { name: t("Bounty"), color: "#ffd700", health: 3, speed: 1, armor: 1, points: 10 },
};

/**
 * What felling a bounty pays besides its points: a coin worth this much, and a medkit.
 */
export const BOUNTY_REWARD = { coins: 1000 } as const;

/**
 * An explosive elite's burst as it dies: how far it reaches, its damage to zombies, and to the player.
 */
export const ELITE_BLAST = { radius: 70, damage: 6, playerDamage: 18 } as const;

/**
 * What a splitting elite splits into: how many, and the share of its health each has.
 */
export const ELITE_SPLIT = { count: 2, health: 0.4 } as const;
