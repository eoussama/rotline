import type { TRoundPlan } from "./rounds";

import { THREAT_EFFECTS } from "../content/threat";
import { FASTEST } from "./rounds";



/**
 * What a tier of threat makes of a run, each multiplying what it would be without: zombies' health, blows
 * and speed, and what of the run's earnings is banked.
 */
export interface TThreat {
  readonly health: number;
  readonly blows: number;
  readonly speed: number;
  readonly pay: number;
}

/**
 * Works out what a tier of threat makes of a run.
 *
 * @param tier The tier, or 0 for none
 * @returns What it multiplies
 */
export function threatOf(tier: number): TThreat {
  const { health, blows, speed, pay } = THREAT_EFFECTS;

  return { health: 1 + health * tier, blows: 1 + blows * tier, speed: 1 + Math.min(speed.most, speed.each * tier), pay: 1 + pay * tier };
}

/**
 * Makes a round harder by a tier of threat. However high it is, zombies stay slower than the player.
 *
 * @param plan The round's plan
 * @param tier The tier, or 0 for none
 * @returns The harder plan
 */
export function threatenedPlan(plan: TRoundPlan, tier: number): TRoundPlan {
  if (tier === 0) {
    return plan;
  }

  const { health, blows, speed } = threatOf(tier);

  return { ...plan, zombieHealth: Math.round(plan.zombieHealth * health), blowFactor: plan.blowFactor * blows, speedFactor: Math.min(plan.speedFactor * speed, FASTEST) };
}
