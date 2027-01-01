import type { TNullable } from "@eoussama/core";
import type { TModifierId, TModifierSpec } from "../content/modifiers";
import type { TRandom } from "./random";
import type { TCast } from "./roster";
import type { TRoundPlan } from "./rounds";

import { MODIFIERS } from "../content/modifiers";
import { pickOne } from "./random";
import { hasDebuted, specialRound } from "./roster";



/**
 * When rounds come with a modifier: none before this round, and then this share of the regular
 * rounds after it, never two in a row and never a special round, which is its own twist.
 */
export const MODIFIER_RULES = { from: 4, chance: 0.4 } as const;

/**
 * Rolls the modifier a round comes with, if any, from those the player has unlocked.
 *
 * @param round The round
 * @param unlocked The modifiers that can come
 * @param previous The modifier the round before came with, which never comes twice in a row
 * @param random The dice
 * @param cast The run's cast
 * @returns The modifier, or `null` for a round as it is
 */
export function rollModifier(round: number, unlocked: readonly TModifierId[], previous: TNullable<TModifierId>, random: TRandom, cast?: TCast): TNullable<TModifierId> {
  if (round < MODIFIER_RULES.from || specialRound(round, cast) !== null || previous !== null) {
    return null;
  }

  if (random() >= MODIFIER_RULES.chance) {
    return null;
  }

  return pickOne(unlocked, random);
}

/**
 * Leaves out the modifiers that send only kinds the player hasn't met by a round, and those made of what's left out of
 * the run.
 *
 * @param modifiers The modifiers
 * @param round The round
 * @param cast The run's cast
 * @returns Those the round can come with
 */
export function fairModifiers(modifiers: readonly TModifierId[], round: number, cast: TCast): TModifierId[] {
  const { off } = cast;

  if (off.includes("twists")) {
    return [];
  }

  return modifiers.filter((id) => {
    const { kinds, elites, bounty } = MODIFIERS[id];

    return !(off.includes("elites") && (elites > 1 || bounty)) && (kinds?.every(kind => hasDebuted(kind, round, cast)) ?? true);
  });
}

/**
 * Changes a round's plan by its modifier: how many come, how tough, and how fast they arrive. How
 * many can be out at once never changes, nor how fast they walk, so a round is never unfair.
 *
 * @param plan The round's plan
 * @param modifier Its modifier, or `null`
 * @returns The plan the round plays by
 */
export function modifiedPlan(plan: TRoundPlan, modifier: TNullable<TModifierSpec>): TRoundPlan {
  if (!modifier) {
    return plan;
  }

  return {
    ...plan,
    total: Math.max(1, Math.round(plan.total * modifier.zombies)),
    zombieHealth: Math.max(1, Math.round(plan.zombieHealth * modifier.health)),
    spawnInterval: plan.spawnInterval * modifier.spawns,
  };
}

/**
 * Gets the modifiers a player can meet: the starters, and those they've unlocked.
 *
 * @param unlocked The modifiers milestones have unlocked
 * @returns Every modifier that can come
 */
export function availableModifiers(unlocked: ReadonlySet<TModifierId>): TModifierId[] {
  return Object.values(MODIFIERS).filter(spec => spec.starter || unlocked.has(spec.id)).map(spec => spec.id);
}
