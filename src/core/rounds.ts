import type { TNullable } from "@eoussama/core";
import type { TSpecialRound } from "./roster";

import { specialRound } from "./roster";



/**
 * What a round throws at the player.
 */
export interface TRoundPlan {
  /** A hound or boss round, or `null` for a regular one */
  readonly special: TNullable<TSpecialRound>;
  /** How many zombies the round spawns in total, not counting a boss */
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
 * Gets the plan for a round. Every value grows with the round; the first rounds come quickly, so
 * a run gets going without a wait. A hound round sends a smaller pack, a boss round half the
 * usual wave besides the boss, and the Butcher comes with a full one.
 *
 * @param round The round number, from 1
 * @returns The plan
 */
export function roundPlan(round: number): TRoundPlan {
  const step = round - 1;
  const special = specialRound(round);
  const regular = Math.round(7 + 2.5 * step + 0.4 * step * step);
  const totals: Readonly<Record<TSpecialRound | "regular", number>> = {
    regular,
    hounds: Math.round(4 + 0.8 * round),
    boss: Math.round(regular / 2),
    butcher: regular,
  };

  return {
    special,
    total: totals[special ?? "regular"],
    maxAlive: Math.min(24 + 2 * step, 60),
    spawnInterval: Math.max(0.25, 0.85 - 0.06 * step),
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
 * @param after The round already behind, so the run starts with the next one
 * @returns The state
 */
export function createRounds(firstBreak: number, after = 0): TRoundState {
  return { round: after, phase: "break", timer: firstBreak, toSpawn: 0 };
}

/**
 * Cuts a break short, so the next round starts on the next step.
 *
 * @param state The current state
 * @returns The new state and the seconds of the break skipped, or `null` outside a break
 */
export function startEarly(state: TRoundState): TNullable<{ readonly state: TRoundState; readonly skipped: number }> {
  if (state.phase !== "break" || state.timer <= 0) {
    return null;
  }

  return { state: { ...state, timer: 0 }, skipped: state.timer };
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
