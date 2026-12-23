import type { TBurn } from "../core/burn";
import type { TChill } from "./weapons";
import { t } from "../core/words";



/**
 * The traps built into the town's streets, each switched on at its terminal: cut power lines, a
 * burst gas main, and a leaking coolant line.
 */
export type TTrapKind = "wires" | "fire" | "frost";

/**
 * A trap: what it's called, what switching it on is called, its color, how often it's the one a
 * crossing gets, and what it does to those standing on it while it runs. Damage is a share of a
 * walker's health this round, so it holds up however late the round.
 */
export interface TTrapSpec {
  readonly name: string;
  readonly action: string;
  readonly color: string;
  readonly weight: number;
  /** What it does to a zombie each second */
  readonly damage: number;
  /** What it does to the player each second, in health */
  readonly playerDamage: number;
  /** How it sets zombies burning, by a walker's health each second */
  readonly burn?: TBurn;
  /** How it chills zombies */
  readonly chill?: TChill;
}

/**
 * Every trap.
 */
export const TRAPS: Readonly<Record<TTrapKind, TTrapSpec>> = {
  wires: { name: t("Live wires"), action: t("Switch on the live wires"), color: "#4fb3ff", weight: 5, damage: 0.8, playerDamage: 40 },
  fire: { name: t("Fire jets"), action: t("Light the gas main"), color: "#ff7a2a", weight: 4, damage: 0.2, playerDamage: 30, burn: { seconds: 2.5, perSecond: 0.55 } },
  // It freezes rather than kills: what crawls through it breaks under anything else.
  frost: { name: t("Coolant leak"), action: t("Open the coolant line"), color: "#9fe4ff", weight: 3, damage: 0.12, playerDamage: 0, chill: { seconds: 2.5, slow: 0.22, brittle: 2 } },
};
