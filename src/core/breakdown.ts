import type { TNullable } from "@eoussama/core";
import type { TZombieKind } from "../content/zombies";



/**
 * How one kind of zombie breaks down under its wounds into another: a walker bursting into the
 * skeleton runner, a runner losing its legs and crawling. Rare early on, likelier every round, but
 * never as likely as simply dying.
 */
export interface TBreakdown {
  readonly from: TZombieKind;
  readonly to: TZombieKind;
  /** The share of its health a hit must take it under to break it down */
  readonly below: number;
  /** The chance it breaks down in round 1 */
  readonly chance: number;
  /** How much likelier each round after the first */
  readonly perRound: number;
  /** The likeliest it ever gets */
  readonly most: number;
}

/**
 * The chance a zombie breaks down when wounded badly enough, in a round.
 *
 * @param rule How it breaks down
 * @param round The round, from 1
 * @returns The chance, from 0 to 1
 */
export function breakdownChance(rule: TBreakdown, round: number): number {
  return Math.min(rule.most, rule.chance + rule.perRound * Math.max(0, round - 1));
}

/**
 * Rolls whether a hit breaks a zombie down into another kind. Each zombie gets one roll, on the
 * hit that first takes it under its kind's threshold, so the odds don't pile up over later hits.
 *
 * @param kind The zombie's kind
 * @param before The health it had before the hit
 * @param after The health it has left
 * @param maxHealth The health it had whole
 * @param round The round, from 1
 * @param rules How each kind breaks down
 * @param random Returns a number from 0 up to 1
 * @returns The kind it becomes, or `null` if it holds together
 */
export function breakDown(kind: TZombieKind, before: number, after: number, maxHealth: number, round: number, rules: readonly TBreakdown[], random: () => number): TNullable<TZombieKind> {
  const rule = rules.find(candidate => candidate.from === kind);
  const threshold = (rule?.below ?? 0) * maxHealth;

  if (!rule || after <= 0 || after > threshold || before <= threshold) {
    return null;
  }

  return random() < breakdownChance(rule, round) ? rule.to : null;
}
