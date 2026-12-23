import { t } from "../core/words";



/**
 * The goals a round can set, one at a time.
 */
export type TContractId = "blades" | "precision" | "demolition" | "streak" | "untouched" | "blitz" | "hunter" | "coins";

/**
 * A round's goal: what it asks, how much of it, and how it pays.
 */
export interface TContractSpec {
  readonly id: TContractId;
  /** What it asks, with the number in it */
  readonly goal: (target: number) => string;
  /** How much of it a round asks */
  readonly target: (round: number) => number;
  /** The first round it can come up in */
  readonly from: number;
  /** Multiplies what it pays, by how hard it is */
  readonly pay: number;
  /** Whether it's met by reaching the round's end without missing it, rather than by counting up to it */
  readonly lasting?: boolean;
  /** Seconds from the round's start it must be met in, where it's against the clock */
  readonly within?: number;
}

/**
 * Grows a target with the rounds, up to a most.
 *
 * @param first The target in the first round
 * @param perRound How much more each round asks
 * @param most The most it ever asks
 * @returns What a round asks
 */
function growing(first: number, perRound: number, most: number): (round: number) => number {
  return round => Math.min(most, Math.round(first + perRound * (round - 1)));
}

/**
 * Every goal.
 */
export const CONTRACTS: Readonly<Record<TContractId, TContractSpec>> = {
  blades: { id: "blades", goal: target => t("Kill {count} with melee", { count: target }), target: growing(3, 0.9, 18), from: 1, pay: 1.1 },
  precision: { id: "precision", goal: target => t("Land {count} critical hits", { count: target }), target: growing(3, 1, 25), from: 2, pay: 1 },
  demolition: { id: "demolition", goal: target => t("Blow up {count}", { count: target }), target: growing(3, 0.8, 16), from: 2, pay: 1.3 },
  streak: { id: "streak", goal: target => t("Reach a {count} kill streak", { count: target }), target: growing(6, 1.6, 45), from: 1, pay: 1.2 },
  untouched: { id: "untouched", goal: target => t("Take under {count} damage", { count: target }), target: () => 30, from: 2, pay: 1.5, lasting: true },
  blitz: { id: "blitz", goal: target => t("Kill {count} in 30 seconds", { count: target }), target: growing(5, 0.9, 22), from: 3, pay: 1.2, within: 30 },
  hunter: { id: "hunter", goal: target => t("Kill {count} special zombies", { count: target }), target: growing(1, 0.4, 10), from: 6, pay: 1.2 },
  coins: { id: "coins", goal: target => t("Pick up {count} coins", { count: target }), target: growing(5, 1.2, 30), from: 1, pay: 0.9 },
};

/**
 * What meeting a goal pays: the first round's, how much more each round, and how much more each
 * goal met in a row pays, up to a most.
 */
export const CONTRACT_PAY = { first: 150, perRound: 45, inRow: 0.25, most: 2 } as const;
