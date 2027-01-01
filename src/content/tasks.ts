import type { TDeedSpec } from "./deeds";

import { t } from "../core/words";
import { DEEDS } from "./deeds";



/**
 * The small tasks a day can set.
 */
export type TTaskId = "kills" | "melee" | "criticals" | "coins" | "goals" | "doors" | "round" | "combo" | "abilities" | "spins" | "spent";

/**
 * A day's task: what it asks and what in a run counts toward it, which takes the best of the day's runs or adds up over
 * them, and how much of it.
 */
export interface TTaskSpec extends TDeedSpec {
  readonly id: TTaskId;
  readonly target: number;
}

/**
 * Every task. Each can be done by a new player with nothing unlocked, in a run or two.
 */
export const TASKS: readonly TTaskSpec[] = [
  { ...DEEDS.kills, id: "kills", target: 150 },
  { ...DEEDS.melee, id: "melee", target: 25 },
  { ...DEEDS.criticals, id: "criticals", target: 20 },
  { ...DEEDS.coins, id: "coins", target: 40 },
  { ...DEEDS.goals, id: "goals", target: 3 },
  { ...DEEDS.doors, id: "doors", target: 3 },
  { ...DEEDS.round, id: "round", target: 7 },
  { ...DEEDS.streak, id: "combo", target: 25 },
  { ...DEEDS.abilities, id: "abilities", target: 4 },
  { ...DEEDS.spins, goal: () => t("Roll the mystery box twice"), id: "spins", target: 2 },
  { ...DEEDS.spent, id: "spent", target: 5000 },
];

/**
 * How many tasks a day sets, what each pays, and what doing them all pays on top.
 */
export const TASK_PAY = { count: 3, each: 1000, all: 1500 } as const;

/**
 * What playing days in a row pays, on each day's first run: this much for each day so far, up to a week's.
 */
export const STREAK_PAY = { perDay: 500, days: 7 } as const;
