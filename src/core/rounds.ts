/**
 * What a round throws at the player.
 */
export interface TRoundPlan {
  /** How many zombies the round spawns in total */
  readonly total: number;
  /** The most zombies alive at once */
  readonly maxAlive: number;
  /** Seconds between spawns */
  readonly spawnInterval: number;
  /** Each zombie's health, in whole pistol hits */
  readonly zombieHealth: number;
  /** Multiplies the zombies' walking speed */
  readonly speedFactor: number;
}

/**
 * Gets the plan for a round. Every value grows with the round, gently at first.
 *
 * @param round The round number, from 1
 * @returns The plan
 */
export function roundPlan(round: number): TRoundPlan {
  const step = round - 1;

  return {
    total: Math.round(6 + 2 * step + 0.4 * step * step),
    maxAlive: Math.min(24 + 2 * step, 60),
    spawnInterval: Math.max(0.25, 1.1 - 0.08 * step),
    zombieHealth: Math.round(2 * 1.15 ** step),
    speedFactor: Math.min(1 + 0.04 * step, 1.6),
  };
}

/**
 * Where the rounds are: fighting, or on a break before the next round.
 */
export interface TRoundState {
  readonly round: number;
  readonly phase: "break" | "fighting";
  /** Seconds left on the break, or until the next spawn while fighting */
  readonly timer: number;
  /** Zombies the current round still has to spawn */
  readonly toSpawn: number;
}

/**
 * What happened during one step of the rounds.
 */
export interface TRoundStep {
  readonly state: TRoundState;
  /** Zombies to spawn now */
  readonly spawn: number;
  /** The round that started this step, if one did */
  readonly started?: number;
  /** The round that was cleared this step, if one was */
  readonly cleared?: number;
}

/**
 * The state before round 1: a short break to get ready.
 *
 * @param firstBreak Seconds before round 1 starts
 * @returns The state
 */
export function createRounds(firstBreak: number): TRoundState {
  return { round: 0, phase: "break", timer: firstBreak, toSpawn: 0 };
}

/**
 * Advances the rounds: counts down breaks, spawns on the round's schedule without passing its
 * live cap, and clears the round once everything it spawned is dead.
 *
 * @param state The current state
 * @param seconds The time passed
 * @param alive How many zombies are alive
 * @param breakSeconds The length of the break after a cleared round
 * @returns The new state and what happened
 */
export function stepRounds(state: TRoundState, seconds: number, alive: number, breakSeconds: number): TRoundStep {
  if (state.phase === "break") {
    const timer = state.timer - seconds;

    if (timer > 0) {
      return { state: { ...state, timer }, spawn: 0 };
    }

    const round = state.round + 1;

    return { state: { round, phase: "fighting", timer: 0, toSpawn: roundPlan(round).total }, spawn: 0, started: round };
  }

  if (state.toSpawn === 0 && alive === 0) {
    return { state: { ...state, phase: "break", timer: breakSeconds }, spawn: 0, cleared: state.round };
  }

  const plan = roundPlan(state.round);
  const timer = state.timer - seconds;

  if (timer > 0 || state.toSpawn === 0 || alive >= plan.maxAlive) {
    return { state: { ...state, timer: Math.max(timer, 0) }, spawn: 0 };
  }

  return { state: { ...state, timer: plan.spawnInterval, toSpawn: state.toSpawn - 1 }, spawn: 1 };
}
