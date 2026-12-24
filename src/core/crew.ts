import type { TRoundPlan } from "./rounds";



/**
 * What each player past the first brings to a round: the share by which more zombies come, are up at once
 * and hurry in, and by which a boss holds out longer. Every other zombie takes what it always does, so guns
 * feel the same however many play.
 */
const CREW = {
  total: 0.6,
  alive: { share: 0.45, most: [70, 84, 98, 110] },
  hurry: 0.35,
  boss: 0.55,
} as const;

/**
 * Fits a round to how many play it together.
 *
 * @param plan The round's plan, as one player would have it
 * @param players How many play
 * @returns The plan
 */
export function crewPlan(plan: TRoundPlan, players: number): TRoundPlan {
  const more = players - 1;

  if (more <= 0) {
    return plan;
  }

  const { total, alive, hurry } = CREW;

  return {
    ...plan,
    total: Math.round(plan.total * (1 + total * more)),
    maxAlive: Math.min(Math.round(plan.maxAlive * (1 + alive.share * more)), Math.max(plan.maxAlive, alive.most[Math.min(more, alive.most.length - 1)] ?? 0)),
    spawnInterval: plan.spawnInterval / (1 + hurry * more),
  };
}

/**
 * Tells how much longer a boss holds out against several players.
 *
 * @param players How many play
 * @returns The factor on its health
 */
export function bossGrit(players: number): number {
  return 1 + CREW.boss * Math.max(0, players - 1);
}
