import type { TNullable } from "@eoussama/core";
import type { TRandom } from "./random";
import type { TVec } from "./vec";

import { isDefined } from "@eoussama/core";

import { ZERO } from "./vec";



/**
 * A zombie's special attacks: a charge in a straight line, a leap at where the player stands, a
 * slam around itself, a glob spat or a volley thrown at the player, a scream that rouses the
 * zombies around, and a call that brings more.
 */
export type TPowerMove = "charge" | "leap" | "slam" | "spit" | "volley" | "scream" | "summon";

/**
 * The moves that land the moment their warning ends; a charge starts dashing instead, and a leap
 * lands once it's through the air.
 */
const LANDING: ReadonlySet<TPowerMove> = new Set(["slam", "spit", "volley", "scream", "summon"]);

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
  /** How many it throws in a volley, or calls in a summon */
  readonly count?: number;
  /** How wide a volley fans out, in radians */
  readonly spread?: number;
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
 * Picks the move a zombie would start, if the player stands where one can begin: the slam up
 * close, or else any other in range, at random, so a boss's attacks come in no set order.
 *
 * @param moves The zombie's moves
 * @param target The player, or `null` when out of sight
 * @param random The random generator
 * @returns The move, or `null`
 */
function chooseMove(moves: TMoveSet, target: TPowerTarget, random: TRandom): TNullable<TPowerMove> {
  const inRange = (rules: TMoveRules | undefined): boolean => isDefined(rules) && target.distance <= rules.range && target.distance >= rules.minRange;

  if (inRange(moves.slam)) {
    return "slam";
  }

  const ready = (Object.keys(moves) as TPowerMove[]).filter(move => move !== "slam" && inRange(moves[move]));

  return ready[Math.floor(random() * ready.length)] ?? null;
}

/**
 * Advances a zombie's special attacks.
 *
 * @param state The state
 * @param moves The zombie's moves
 * @param target The player, or `null` when out of sight
 * @param seconds The time passed
 * @param random The random generator, which picks among the moves in range
 * @returns The new state, and the move that lands now, if one does
 */
export function stepPowers(state: TPowerState, moves: TMoveSet, target: TNullable<TPowerTarget>, seconds: number, random: TRandom = Math.random): { state: TPowerState; lands: TNullable<TPowerMove> } {
  const timer = state.timer - seconds;
  const running = timer > EPSILON;
  const rules = moves[state.move];

  switch (state.phase) {
    case "ready": {
      const cooldown = Math.max(0, state.cooldown - seconds);
      const move = cooldown === 0 && isDefined(target) ? chooseMove(moves, target, random) : null;

      if (!isDefined(move) || !isDefined(target)) {
        return { state: { ...state, cooldown }, lands: null };
      }

      return { state: { phase: "windup", move, timer: moves[move]?.windup ?? 0, cooldown: 0, direction: target.direction }, lands: null };
    }

    case "windup":
      if (running) {
        return { state: { ...state, timer }, lands: null };
      }

      // Most moves land the moment their warning ends; a charge starts dashing.
      return { state: { ...state, phase: "active", timer: rules?.duration ?? 0 }, lands: LANDING.has(state.move) ? state.move : null };

    case "active":
      return running ? { state: { ...state, timer }, lands: null } : { state: { ...state, phase: "recover", timer: rules?.recover ?? 0 }, lands: state.move === "leap" ? "leap" : null };

    case "recover":
      return running
        ? { state: { ...state, timer }, lands: null }
        : { state: { ...state, phase: "ready", timer: 0, cooldown: rules?.cooldown ?? 0 }, lands: null };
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
