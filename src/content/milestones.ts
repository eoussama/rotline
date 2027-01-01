import type { TRunStats } from "../core/run-stats";
import type { TModifierId } from "./modifiers";

import { isDefined } from "@eoussama/core";

import { t } from "../core/words";
import { MODIFIERS } from "./modifiers";



/**
 * A small lasting boon a milestone unlocks, which every run after starts with.
 */
export type TBoonId = "deepPockets" | "fieldKit" | "hardened" | "steadyHands" | "sharpEdge" | "keenEye" | "chargedUp" | "wellSupplied" | "seaLegs";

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
  deepPockets: { id: "deepPockets", name: t("Deep Pockets"), description: t("Start every run with 250 more points") },
  fieldKit: { id: "fieldKit", name: t("Field Kit"), description: t("Start every run with one more of each explosive you've unlocked") },
  hardened: { id: "hardened", name: t("Hardened"), description: t("10% more health") },
  steadyHands: { id: "steadyHands", name: t("Steady Hands"), description: t("Reload 10% faster") },
  sharpEdge: { id: "sharpEdge", name: t("Sharp Edge"), description: t("Melee weapons hit 15% harder") },
  keenEye: { id: "keenEye", name: t("Keen Eye"), description: t("3% more critical hits") },
  chargedUp: { id: "chargedUp", name: t("Charged Up"), description: t("Start every run with your ability half charged") },
  wellSupplied: { id: "wellSupplied", name: t("Well Supplied"), description: t("Start every run with 500 more points") },
  seaLegs: { id: "seaLegs", name: t("Sea Legs"), description: t("Walk 4% faster") },
};

/**
 * What the boons give: the points Deep Pockets adds, the explosives Field Kit adds, how much
 * more health Hardened and how much faster reloads Steady Hands give, and how much faster Sea Legs walks.
 */
export const BOON_EFFECTS = {
  points: 250,
  explosives: { grenade: 1, mine: 1 },
  health: 1.1,
  reload: 1.1,
  melee: 1.15,
  crit: 0.03,
  charge: 0.5,
  supplies: 500,
  speed: 1.04,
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
export type TMilestoneId = "round5" | "round10" | "round20" | "butcher" | "hulk" | "matriarch" | "evolution" | "streak" | "goals" | "felled" | "criticals" | "sawyer" | "round30" | "escape";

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
  { id: "round5", goal: t("Reach round 5"), unlock: { kind: "boon", boon: "deepPockets" }, reached: stats => stats.round >= 5 },
  { id: "butcher", goal: t("Fell the Butcher"), unlock: { kind: "boon", boon: "fieldKit" }, reached: stats => isDefined(stats.kinds.butcher) },
  { id: "goals", goal: t("Meet 5 round goals in one run"), unlock: { kind: "boon", boon: "chargedUp" }, reached: stats => stats.goals >= 5 },
  { id: "criticals", goal: t("Land 60 critical hits in one run"), unlock: { kind: "boon", boon: "keenEye" }, reached: stats => stats.criticals >= 60 },
  { id: "round10", goal: t("Reach round 10"), unlock: { kind: "modifier", modifier: "volatile" }, reached: stats => stats.round >= 10 },
  { id: "hulk", goal: t("Fell the Hulk"), unlock: { kind: "modifier", modifier: "bounty" }, reached: stats => isDefined(stats.kinds.boss) },
  { id: "evolution", goal: t("Evolve a gun"), unlock: { kind: "boon", boon: "steadyHands" }, reached: stats => stats.evolutions > 0 },
  { id: "streak", goal: t("Reach a 100 kill streak"), unlock: { kind: "modifier", modifier: "goldenHour" }, reached: stats => stats.bestCombo >= 100 },
  { id: "felled", goal: t("Fell 100 with melee in one run"), unlock: { kind: "boon", boon: "sharpEdge" }, reached: stats => stats.felled >= 100 },
  { id: "escape", goal: t("Get away by boat"), unlock: { kind: "boon", boon: "seaLegs" }, reached: stats => stats.escapes > 0 },
  { id: "round20", goal: t("Reach round 20"), unlock: { kind: "modifier", modifier: "lightsOut" }, reached: stats => stats.round >= 20 },
  { id: "matriarch", goal: t("Fell the Matriarch"), unlock: { kind: "boon", boon: "hardened" }, reached: stats => isDefined(stats.kinds.matriarch) },
  { id: "sawyer", goal: t("Fell the Sawyer"), unlock: { kind: "modifier", modifier: "inferno" }, reached: stats => isDefined(stats.kinds.sawyer) },
  { id: "round30", goal: t("Reach round 30"), unlock: { kind: "boon", boon: "wellSupplied" }, reached: stats => stats.round >= 30 },
];

/**
 * Names what a milestone unlocks, such as "Volatile rounds" or "Deep Pockets".
 *
 * @param unlock What it unlocks
 * @returns The name
 */
export function unlockName(unlock: TUnlock): string {
  return unlock.kind === "modifier" ? t("{name} rounds", { name: MODIFIERS[unlock.modifier].name }) : BOONS[unlock.boon].name;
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
