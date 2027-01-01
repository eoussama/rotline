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
 * Says what a deed asks, by how much of it, in words and as a number.
 */
type TAsk = (count: string, target: number) => string;

/**
 * Builds a deed that adds up over every run.
 *
 * @param of What in a run counts toward it
 * @param ask What it asks
 * @returns The deed
 */
function adding(of: TDeedSpec["of"], ask: TAsk): TDeedSpec {
  return { goal: target => ask(points(target), target), of, amount: points };
}

/**
 * Builds a deed that takes the best a single run came to.
 *
 * @param of What in a run counts toward it
 * @param ask What it asks
 * @param amount Writes how much of it is done
 * @returns The deed
 */
function best(of: TDeedSpec["of"], ask: TAsk, amount: TDeedSpec["amount"] = points): TDeedSpec {
  return { goal: target => ask(amount(target), target), of, amount, best: true };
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
  round: best(stats => stats.round, round => t("Reach round {round}", { round })),
  seconds: best(stats => stats.seconds, time => t("Stay alive for {time} in one run", { time }), clock),
  streak: best(stats => stats.bestCombo, count => t("Reach a {count} kill streak", { count })),
  kills: adding(stats => stats.kills, count => t("Kill {count} zombies", { count })),
  melee: adding(stats => stats.felled, count => t("Kill {count} with melee", { count })),
  blown: adding(stats => stats.blown, count => t("Blow up {count} zombies", { count })),
  ranOver: adding(stats => stats.ranOver, count => t("Run over {count} zombies", { count })),
  elites: adding(stats => stats.elites, count => t("Kill {count} elites", { count })),
  bosses: adding(stats => stats.bosses, count => t("Fell {count} bosses", { count })),
  runner: adding(killed("runner"), count => t("Kill {count} runners", { count })),
  crawler: adding(killed("crawler"), count => t("Kill {count} crawlers", { count })),
  bloater: adding(killed("bloater"), count => t("Kill {count} bloaters", { count })),
  spitter: adding(killed("spitter"), count => t("Kill {count} spitters", { count })),
  leaper: adding(killed("leaper"), count => t("Kill {count} leapers", { count })),
  ember: adding(killed("ember"), count => t("Kill {count} embers", { count })),
  screamer: adding(killed("screamer"), count => t("Kill {count} screamers", { count })),
  riot: adding(killed("riot"), count => t("Kill {count} riot guards", { count })),
  brute: adding(killed("brute"), count => t("Kill {count} brutes", { count })),
  gravecaller: adding(killed("gravecaller"), count => t("Kill {count} gravecallers", { count })),
  hound: adding(killed("hound"), count => t("Kill {count} hounds", { count })),
  butcher: adding(killed("butcher"), (count, target) => (target === 1 ? t("Fell the Butcher") : t("Fell the Butcher {count} times", { count }))),
  criticals: adding(stats => stats.criticals, count => t("Land {count} critical hits", { count })),
  goals: adding(stats => stats.goals, count => t("Meet {count} round goals", { count })),
  doors: adding(stats => stats.doors, count => t("Clear {count} barricades", { count })),
  coins: adding(stats => stats.coins, count => t("Pick up {count} coins", { count })),
  spins: adding(stats => stats.boxSpins, count => t("Roll the mystery box {count} times", { count })),
  spent: adding(stats => stats.spent, count => t("Spend {count} points", { count })),
  abilities: adding(stats => stats.abilities, count => t("Use your ability {count} times", { count })),
  evolutions: adding(stats => stats.evolutions, () => t("Evolve a gun")),
  escapes: adding(stats => stats.escapes, () => t("Get away by boat")),
};

/**
 * The deeds' names, in the order they're listed.
 */
export const DEED_IDS = Object.keys(DEEDS) as readonly TDeedId[];
