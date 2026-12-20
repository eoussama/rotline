import type { TRunStats } from "../core/run-stats";
import type { TModifierId } from "./modifiers";

import { MODIFIERS } from "./modifiers";



/**
 * A small lasting boon a milestone unlocks, which every run after starts with.
 */
export type TBoonId = "deepPockets" | "fieldKit" | "hardened" | "steadyHands";

/**
 * A boon: what it's called and what it does.
 */
export interface TBoonSpec {
  readonly id: TBoonId;
  readonly name: string;
  readonly description: string;
}

/**
 * Every boon. They're kept small: each helps, none decides a run.
 */
export const BOONS: Readonly<Record<TBoonId, TBoonSpec>> = {
  deepPockets: { id: "deepPockets", name: "Deep Pockets", description: "Start every run with 250 more points" },
  fieldKit: { id: "fieldKit", name: "Field Kit", description: "Start every run with a grenade and a sensor bomb more" },
  hardened: { id: "hardened", name: "Hardened", description: "10% more health" },
  steadyHands: { id: "steadyHands", name: "Steady Hands", description: "Reload 10% faster" },
};

/**
 * What the boons give: the points Deep Pockets adds, the explosives Field Kit adds, and how much
 * more health Hardened and how much faster reloads Steady Hands give.
 */
export const BOON_EFFECTS = {
  points: 250,
  explosives: { grenade: 1, mine: 1 },
  health: 1.1,
  reload: 1.1,
} as const;

/**
 * What a milestone unlocks: a round modifier that can come from then on, or a boon.
 */
export type TUnlock
  = | { readonly kind: "modifier"; readonly modifier: TModifierId }
    | { readonly kind: "boon"; readonly boon: TBoonId };

/**
 * A milestone a player can reach in a run.
 */
export type TMilestoneId = "round5" | "round10" | "round20" | "butcher" | "hulk" | "matriarch" | "evolution" | "streak";

/**
 * A milestone: what it asks, what it unlocks, and whether a run so far has reached it.
 */
export interface TMilestoneSpec {
  readonly id: TMilestoneId;
  /** What it asks, such as "Reach round 10" */
  readonly goal: string;
  readonly unlock: TUnlock;
  readonly reached: (stats: TRunStats) => boolean;
}

/**
 * Every milestone, roughly from the first a player reaches to the last.
 */
export const MILESTONES: readonly TMilestoneSpec[] = [
  { id: "round5", goal: "Reach round 5", unlock: { kind: "boon", boon: "deepPockets" }, reached: stats => stats.round >= 5 },
  { id: "butcher", goal: "Fell the Butcher", unlock: { kind: "boon", boon: "fieldKit" }, reached: stats => stats.bosses.includes("butcher") },
  { id: "round10", goal: "Reach round 10", unlock: { kind: "modifier", modifier: "volatile" }, reached: stats => stats.round >= 10 },
  { id: "hulk", goal: "Fell the Hulk", unlock: { kind: "modifier", modifier: "bounty" }, reached: stats => stats.bosses.includes("boss") },
  { id: "evolution", goal: "Evolve a gun", unlock: { kind: "boon", boon: "steadyHands" }, reached: stats => stats.evolutions > 0 },
  { id: "streak", goal: "Reach a 100 kill streak", unlock: { kind: "modifier", modifier: "goldenHour" }, reached: stats => stats.bestCombo >= 100 },
  { id: "round20", goal: "Reach round 20", unlock: { kind: "modifier", modifier: "lightsOut" }, reached: stats => stats.round >= 20 },
  { id: "matriarch", goal: "Fell the Matriarch", unlock: { kind: "boon", boon: "hardened" }, reached: stats => stats.bosses.includes("matriarch") },
];

/**
 * Names what a milestone unlocks, such as "Volatile rounds" or "Deep Pockets".
 *
 * @param unlock What it unlocks
 * @returns The name
 */
export function unlockName(unlock: TUnlock): string {
  return unlock.kind === "modifier" ? `${MODIFIERS[unlock.modifier].name} rounds` : BOONS[unlock.boon].name;
}

/**
 * Says what an unlock does, such as "Every zombie bursts as it dies".
 *
 * @param unlock What it unlocks
 * @returns What it does
 */
export function unlockDescription(unlock: TUnlock): string {
  return unlock.kind === "modifier" ? MODIFIERS[unlock.modifier].description : BOONS[unlock.boon].description;
}
