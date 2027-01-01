import type { TRunStats } from "../core/run-stats";
import type { TZombieKind } from "./zombies";

import { clock, points } from "../core/format";
import { t } from "../core/words";



/**
 * The kinds of zombie a deed asks for.
 */
type TWantedKind = "runner" | "crawler" | "bloater" | "spitter" | "leaper" | "ember" | "screamer" | "riot" | "brute" | "gravecaller" | "hound" | "butcher";

/**
 * What a player gets done over all their runs, or in the best of them, which the armory asks for on top of points.
 */
export type TDeedId
  = | "round" | "seconds" | "streak"
    | "kills" | "melee" | "blown" | "ranOver" | "elites" | "bosses" | TWantedKind
    | "criticals" | "goals" | "doors" | "coins" | "spins" | "spent" | "abilities" | "evolutions" | "escapes";

/**
 * One thing to get done, and how much of it.
 */
export interface TDeed {
  readonly id: TDeedId;
  readonly target: number;
}

/**
 * A kind of deed: what it asks, and what in a run counts toward it.
 */
export interface TDeedSpec {
  /** What it asks, with how much of it */
  readonly goal: (target: number) => string;
  readonly of: (stats: TRunStats) => number;
  /** Whether it takes a single run's best, rather than adding up over every run */
  readonly best?: boolean;
  /** Writes how much of it is done */
  readonly amount: (done: number) => string;
}

/**
 * Builds a deed that adds up over every run.
 *
 * @param of What in a run counts toward it
 * @param goal What it asks
 * @returns The deed
 */
function adding(of: TDeedSpec["of"], goal: TDeedSpec["goal"]): TDeedSpec {
  return { goal, of, amount: points };
}

/**
 * Builds a deed that takes the best a single run came to.
 *
 * @param of What in a run counts toward it
 * @param goal What it asks
 * @param amount Writes how much of it is done
 * @returns The deed
 */
function best(of: TDeedSpec["of"], goal: TDeedSpec["goal"], amount: TDeedSpec["amount"] = points): TDeedSpec {
  return { goal, of, amount, best: true };
}

/**
 * Counts the zombies of a kind a run killed.
 *
 * @param kind The kind
 * @returns What counts them
 */
function killed(kind: TZombieKind): TDeedSpec["of"] {
  return stats => stats.kinds[kind] ?? 0;
}

/**
 * Every kind of deed. None needs anything the armory has yet to sell but the boxes, which come with the first gun for
 * them, a car to run zombies over with, and a bench to evolve a gun at.
 */
export const DEEDS: Readonly<Record<TDeedId, TDeedSpec>> = {
  round: best(stats => stats.round, target => t("Reach round {round}", { round: target })),
  seconds: best(stats => stats.seconds, target => t("Stay alive for {time} in one run", { time: clock(target) }), clock),
  streak: best(stats => stats.bestCombo, target => t("Reach a {count} kill streak", { count: target })),
  kills: adding(stats => stats.kills, target => t("Kill {count} zombies", { count: points(target) })),
  melee: adding(stats => stats.felled, target => t("Kill {count} with melee", { count: points(target) })),
  blown: adding(stats => stats.blown, target => t("Blow up {count} zombies", { count: points(target) })),
  ranOver: adding(stats => stats.ranOver, target => t("Run over {count} zombies", { count: points(target) })),
  elites: adding(stats => stats.elites, target => t("Kill {count} elites", { count: points(target) })),
  bosses: adding(stats => stats.bosses.length, target => t("Fell {count} bosses", { count: points(target) })),
  runner: adding(killed("runner"), target => t("Kill {count} runners", { count: points(target) })),
  crawler: adding(killed("crawler"), target => t("Kill {count} crawlers", { count: points(target) })),
  bloater: adding(killed("bloater"), target => t("Kill {count} bloaters", { count: points(target) })),
  spitter: adding(killed("spitter"), target => t("Kill {count} spitters", { count: points(target) })),
  leaper: adding(killed("leaper"), target => t("Kill {count} leapers", { count: points(target) })),
  ember: adding(killed("ember"), target => t("Kill {count} embers", { count: points(target) })),
  screamer: adding(killed("screamer"), target => t("Kill {count} screamers", { count: points(target) })),
  riot: adding(killed("riot"), target => t("Kill {count} riot guards", { count: points(target) })),
  brute: adding(killed("brute"), target => t("Kill {count} brutes", { count: points(target) })),
  gravecaller: adding(killed("gravecaller"), target => t("Kill {count} gravecallers", { count: points(target) })),
  hound: adding(killed("hound"), target => t("Kill {count} hounds", { count: points(target) })),
  butcher: adding(killed("butcher"), target => (target === 1 ? t("Fell the Butcher") : t("Fell the Butcher {count} times", { count: target }))),
  criticals: adding(stats => stats.criticals, target => t("Land {count} critical hits", { count: points(target) })),
  goals: adding(stats => stats.goals, target => t("Meet {count} round goals", { count: target })),
  doors: adding(stats => stats.doors, target => t("Clear {count} barricades", { count: target })),
  coins: adding(stats => stats.coins, target => t("Pick up {count} coins", { count: points(target) })),
  spins: adding(stats => stats.boxSpins, target => t("Roll the mystery box {count} times", { count: target })),
  spent: adding(stats => stats.spent, target => t("Spend {count} points", { count: points(target) })),
  abilities: adding(stats => stats.abilities, target => t("Use your ability {count} times", { count: target })),
  evolutions: adding(stats => stats.evolutions, () => t("Evolve a gun")),
  escapes: adding(stats => stats.escapes, () => t("Get away by boat")),
};

/**
 * The deeds' names, in the order they're listed.
 */
export const DEED_IDS = Object.keys(DEEDS) as readonly TDeedId[];
