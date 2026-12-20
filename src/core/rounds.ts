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
 * How rounds grow.
 *
 * - **Zombies:** a regular wave's size, a first round's and how it grows each round, straight and
 *   on a curve, and a hound pack's.
 * - **Health:** a walker's health in pistol hits in round 1, growing by `early` a round up to the
 *   `knee` round and by `late` after, so late rounds stay fights rather than turning zombies into
 *   sponges; the press comes from their numbers, elites and specials instead.
 * - **Alive:** the most on the town at once, growing to a cap.
 * - **Spawns:** seconds between arrivals, from round 1's, shrinking to the quickest.
 * - **Speed:** how much faster zombies get each round, to a cap that keeps every regular kind slower
 *   than the player, a runner included, so a dash or a sprint always gets them clear.
 */
const GROWTH = {
  zombies: { first: 10, perRound: 3.5, curve: 0.38 },
  hounds: { first: 5, perRound: 1 },
  health: { first: 2, early: 1.15, late: 1.1, knee: 15 },
  alive: { first: 24, perRound: 2, most: 70 },
  spawns: { first: 0.7, perRound: 0.05, least: 0.25 },
  speed: { perRound: 0.04, most: 1.45 },
} as const;

/**
 * Gets the plan for a round. Every value grows with the round; the first rounds come quickly, so
 * a run gets going without a wait. A hound round sends a pack, a boss round half the usual wave
 * besides the boss, and the Butcher comes with a full one.
 *
 * @param round The round number, from 1
 * @returns The plan
 */
export function roundPlan(round: number): TRoundPlan {
  const step = round - 1;
  const special = specialRound(round);
  const { zombies, hounds, health, alive, spawns, speed } = GROWTH;
  const regular = Math.round(zombies.first + zombies.perRound * step + zombies.curve * step * step);
  const totals: Readonly<Record<TSpecialRound | "regular", number>> = {
    regular,
    hounds: Math.round(hounds.first + hounds.perRound * round),
    boss: Math.round(regular / 2),
    butcher: regular,
  };
  const early = Math.min(step, health.knee - 1);
  const late = Math.max(0, step - (health.knee - 1));

  return {
    special,
    total: totals[special ?? "regular"],
    maxAlive: Math.min(alive.first + alive.perRound * step, alive.most),
    spawnInterval: Math.max(spawns.least, spawns.first - spawns.perRound * step),
    zombieHealth: Math.round(health.first * health.early ** early * health.late ** late),
    speedFactor: Math.min(1 + speed.perRound * step, speed.most),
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
 * @param plan Gets a round's plan, such as with its modifier; the round's own by default
 * @returns The new state and what happened
 */
export function stepRounds(state: TRoundState, seconds: number, alive: number, breakSeconds: number, plan: (round: number) => TRoundPlan = roundPlan): TRoundStep {
  if (state.phase === "break") {
    const timer = state.timer - seconds;

    if (timer > 0) {
      return { state: { ...state, timer }, spawn: 0 };
    }

    const round = state.round + 1;

    return { state: { round, phase: "fighting", timer: 0, toSpawn: plan(round).total }, spawn: 0, started: round };
  }

  if (state.toSpawn === 0 && alive === 0) {
    return { state: { ...state, phase: "break", timer: breakSeconds }, spawn: 0, cleared: state.round };
  }

  const now = plan(state.round);
  const timer = state.timer - seconds;

  if (timer > 0 || state.toSpawn === 0 || alive >= now.maxAlive) {
    return { state: { ...state, timer: Math.max(timer, 0) }, spawn: 0 };
  }

  return { state: { ...state, timer: now.spawnInterval, toSpawn: state.toSpawn - 1 }, spawn: 1 };
}
