import type { TRunStats } from "../core/run-stats";

import { points } from "../core/format";
import { t } from "../core/words";



/**
 * The small tasks a day can set.
 */
export type TTaskId = "kills" | "melee" | "criticals" | "coins" | "goals" | "doors" | "round" | "combo" | "abilities" | "spins" | "spent";

/**
 * A day's task: what it asks, how much of it, and what in a run counts toward it.
 */
export interface TTaskSpec {
  readonly id: TTaskId;
  /** What it asks, with the number in it */
  readonly goal: (target: number) => string;
  readonly target: number;
  readonly of: (stats: TRunStats) => number;
  /** Whether it takes a single run's best, rather than adding up over the day's runs */
  readonly best?: boolean;
}

/**
 * Every task. Each can be done by a new player with nothing unlocked, in a run or two.
 */
export const TASKS: readonly TTaskSpec[] = [
  { id: "kills", goal: target => t("Kill {count} zombies", { count: target }), target: 150, of: stats => stats.kills },
  { id: "melee", goal: target => t("Kill {count} with melee", { count: target }), target: 25, of: stats => stats.felled },
  { id: "criticals", goal: target => t("Land {count} critical hits", { count: target }), target: 20, of: stats => stats.criticals },
  { id: "coins", goal: target => t("Pick up {count} coins", { count: target }), target: 40, of: stats => stats.coins },
  { id: "goals", goal: target => t("Meet {count} round goals", { count: target }), target: 3, of: stats => stats.goals },
  { id: "doors", goal: target => t("Clear {count} barricades", { count: target }), target: 3, of: stats => stats.doors },
  { id: "round", goal: target => t("Reach round {round}", { round: target }), target: 7, of: stats => stats.round, best: true },
  { id: "combo", goal: target => t("Reach a {count} kill streak", { count: target }), target: 25, of: stats => stats.bestCombo, best: true },
  { id: "abilities", goal: target => t("Use your ability {count} times", { count: target }), target: 4, of: stats => stats.abilities },
  { id: "spins", goal: () => t("Roll the mystery box twice"), target: 2, of: stats => stats.boxSpins },
  { id: "spent", goal: target => t("Spend {count} points", { count: points(target) }), target: 5000, of: stats => stats.spent },
];

/**
 * How many tasks a day sets, what each pays, and what doing them all pays on top.
 */
export const TASK_PAY = { count: 3, each: 1000, all: 1500 } as const;

/**
 * What playing days in a row pays, on each day's first run: this much for each day so far, up to a week's.
 */
export const STREAK_PAY = { perDay: 500, days: 7 } as const;
