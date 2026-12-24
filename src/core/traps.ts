import type { TTrapKind } from "../content/traps";
import type { TStock } from "./armory";
import type { TTile } from "./grid";
import type { TScore } from "./scoring";
import type { TOffer } from "./stations";

import { invariant } from "@eoussama/core";

import { TRAPS } from "../content/traps";
import { FULL_STOCK, inStock } from "./armory";
import { distance } from "./vec";



/**
 * Paid live cables across a road: switched on at their terminal, they kill zombies that cross them
 * and hurt the player.
 */
export interface TTrap {
  readonly id: number;
  readonly cost: number;
  readonly tiles: readonly TTile[];
  readonly kind: TTrapKind;
  /** Where its terminal stands, the box it's switched on at */
  readonly terminal: TTile;
}

/**
 * Pairs each trap with its own terminal, closest pairs first, so no two traps share one.
 *
 * @param traps The traps, without terminals
 * @param terminals Where the terminals stand
 * @returns The traps with their terminals
 */
export function withTerminals(traps: readonly Omit<TTrap, "terminal">[], terminals: readonly TTile[]): TTrap[] {
  invariant(terminals.length >= traps.length, `The map has ${traps.length} traps but ${terminals.length} terminals; each trap needs its own`);

  const gap = (trap: Omit<TTrap, "terminal">, terminal: TTile): number => Math.min(...trap.tiles.map(tile => distance(tile, terminal)));
  const pairs = traps.flatMap((trap, index) => terminals.map(terminal => ({ index, terminal, gap: gap(trap, terminal) }))).sort((a, b) => a.gap - b.gap);
  const paired = new Map<number, TTile>();
  const taken = new Set<TTile>();

  for (const { index, terminal } of pairs) {
    if (!paired.has(index) && !taken.has(terminal)) {
      paired.set(index, terminal);
      taken.add(terminal);
    }
  }

  return traps.map((trap, index) => {
    const terminal = paired.get(index);

    invariant(terminal, `Trap ${trap.id} has no terminal`);

    return { ...trap, terminal };
  });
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
 * @param longer Multiplies that, such as with a perk
 * @returns The state
 */
export function switchOn(rules: TTrapRules, longer = 1): TTrapState {
  return { phase: "on", timer: rules.seconds * longer };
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
 * @param stock What the player can buy; everything by default
 * @returns The offer
 */
export function trapOffer(trap: TTrap, state: TTrapState, score: TScore, stock: TStock = FULL_STOCK): TOffer {
  const blocked = !inStock(stock, "trap", trap.kind) ? "armory" : state.phase === "on" ? "busy" : state.phase === "cooling" ? "cooling" : score.score < trap.cost ? "points" : null;

  return { action: "trap", label: TRAPS[trap.kind].action, price: trap.cost, scoreGate: 0, blocked };
}
