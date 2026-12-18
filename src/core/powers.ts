import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";

import { isDefined } from "@eoussama/core";

import { ZERO } from "./vec";



/**
 * A big zombie's special attacks: a charge in a straight line, and a slam around itself.
 */
export type TPowerMove = "charge" | "slam";

/**
 * Time left below this counts as none, so phases end on time despite rounding.
 */
const EPSILON = 1e-6;

/**
 * When and how a move is used.
 */
export interface TMoveRules {
  /** The move starts only with the player within this distance */
  readonly range: number;
  /** ...and no closer than this */
  readonly minRange: number;
  /** Seconds of warning before it lands */
  readonly windup: number;
  /** Seconds it lasts once it lands: a charge's dash; a slam lands at once */
  readonly duration: number;
  /** Seconds standing still afterward */
  readonly recover: number;
  /** Seconds before any move can start again */
  readonly cooldown: number;
}

/**
 * The moves a zombie has.
 */
export type TMoveSet = Partial<Readonly<Record<TPowerMove, TMoveRules>>>;

/**
 * Where a zombie is in its special attacks.
 */
export interface TPowerState {
  /** Chasing normally, warning, attacking, or catching its breath */
  readonly phase: "ready" | "windup" | "active" | "recover";
  readonly move: TPowerMove;
  /** Seconds left in the phase */
  readonly timer: number;
  /** Seconds before a move can start, while ready */
  readonly cooldown: number;
  /** Where a charge heads, fixed when its warning starts */
  readonly direction: TVec;
}

/**
 * The player, as a big zombie sees them.
 */
export interface TPowerTarget {
  /** The unit direction to the player */
  readonly direction: TVec;
  readonly distance: number;
}

/**
 * A zombie ready to use its moves, after a first cooldown.
 *
 * @param cooldown Seconds before the first move
 * @returns The state
 */
export function createPowers(cooldown: number): TPowerState {
  return { phase: "ready", move: "charge", timer: 0, cooldown, direction: ZERO };
}

/**
 * Picks the move a zombie would start, if the player stands where one can begin. The slam is
 * preferred up close.
 *
 * @param moves The zombie's moves
 * @param target The player, or `null` when out of sight
 * @returns The move, or `null`
 */
function chooseMove(moves: TMoveSet, target: TPowerTarget): TNullable<TPowerMove> {
  const inRange = (rules: TMoveRules | undefined): boolean => isDefined(rules) && target.distance <= rules.range && target.distance >= rules.minRange;

  if (inRange(moves.slam)) {
    return "slam";
  }

  return inRange(moves.charge) ? "charge" : null;
}

/**
 * Advances a big zombie's special attacks.
 *
 * @param state The state
 * @param moves The zombie's moves
 * @param target The player, or `null` when out of sight
 * @param seconds The time passed
 * @returns The new state, and whether a slam lands now
 */
export function stepPowers(state: TPowerState, moves: TMoveSet, target: TNullable<TPowerTarget>, seconds: number): { state: TPowerState; slams: boolean } {
  const timer = state.timer - seconds;
  const running = timer > EPSILON;
  const rules = moves[state.move];

  switch (state.phase) {
    case "ready": {
      const cooldown = Math.max(0, state.cooldown - seconds);
      const move = cooldown === 0 && isDefined(target) ? chooseMove(moves, target) : null;

      if (!isDefined(move) || !isDefined(target)) {
        return { state: { ...state, cooldown }, slams: false };
      }

      return { state: { phase: "windup", move, timer: moves[move]?.windup ?? 0, cooldown: 0, direction: target.direction }, slams: false };
    }

    case "windup":
      if (running) {
        return { state: { ...state, timer }, slams: false };
      }

      // A slam lands the moment its warning ends; a charge starts dashing.
      return { state: { ...state, phase: "active", timer: rules?.duration ?? 0 }, slams: state.move === "slam" };

    case "active":
      return running ? { state: { ...state, timer }, slams: false } : { state: { ...state, phase: "recover", timer: rules?.recover ?? 0 }, slams: false };

    case "recover":
      return running
        ? { state: { ...state, timer }, slams: false }
        : { state: { ...state, phase: "ready", timer: 0, cooldown: rules?.cooldown ?? 0 }, slams: false };
  }
}

/**
 * Cuts a charge short, such as when it hits a wall or the player.
 *
 * @param state The state
 * @param moves The zombie's moves
 * @returns The new state, recovering
 */
export function endCharge(state: TPowerState, moves: TMoveSet): TPowerState {
  return state.phase === "active" && state.move === "charge" ? { ...state, phase: "recover", timer: moves.charge?.recover ?? 0 } : state;
}
