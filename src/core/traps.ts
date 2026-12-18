import type { TTile } from "./grid";
import type { TScore } from "./scoring";
import type { TOffer } from "./stations";



/**
 * A paid electric floor: switched on, it kills zombies that cross it and hurts the player.
 */
export interface TTrap {
  readonly id: number;
  readonly cost: number;
  readonly tiles: readonly TTile[];
}

/**
 * Where a trap is in its cycle.
 */
export interface TTrapState {
  readonly phase: "off" | "on" | "cooling";
  /** Seconds left in the phase */
  readonly timer: number;
}

/**
 * How long a trap runs, and rests before it can run again.
 */
export interface TTrapRules {
  readonly seconds: number;
  readonly cooldown: number;
}

/**
 * A trap ready to switch on.
 *
 * @returns The state
 */
export function createTrap(): TTrapState {
  return { phase: "off", timer: 0 };
}

/**
 * Switches a trap on.
 *
 * @param rules How long it runs
 * @returns The state
 */
export function switchOn(rules: TTrapRules): TTrapState {
  return { phase: "on", timer: rules.seconds };
}

/**
 * Runs a trap's cycle: on, then cooling, then off again.
 *
 * @param state The state
 * @param rules How long each phase lasts
 * @param seconds The time passed
 * @returns The new state
 */
export function stepTrap(state: TTrapState, rules: TTrapRules, seconds: number): TTrapState {
  if (state.phase === "off") {
    return state;
  }

  const timer = state.timer - seconds;

  if (timer > 0) {
    return { ...state, timer };
  }

  return state.phase === "on" ? { phase: "cooling", timer: rules.cooldown } : createTrap();
}

/**
 * Gets what a trap's switch offers: switching it on, unless it's running or resting.
 *
 * @param trap The trap
 * @param state Its state
 * @param score The run's score, which pays for it
 * @returns The offer
 */
export function trapOffer(trap: TTrap, state: TTrapState, score: TScore): TOffer {
  const blocked = state.phase === "on" ? "busy" : state.phase === "cooling" ? "cooling" : score.score < trap.cost ? "points" : null;

  return { action: "trap", label: "Switch on the electric floor", price: trap.cost, scoreGate: 0, blocked };
}
