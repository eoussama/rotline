import type { TNullable } from "@eoussama/core";
import type { TModeId } from "../content/modes";

import { MODE_RULES } from "../content/modes";



/**
 * How a run ended: the player fell, the clock ran out, or the target round was held.
 */
export type TOutcome = "fell" | "timeUp" | "held";

/**
 * Checks whether a run's mode has ended it: against the clock once time is up, or at the target
 * round once it's cleared. Survival only ends when the player falls.
 *
 * @param mode The mode
 * @param seconds The seconds the run has lasted
 * @param cleared The last round cleared, or 0 for none
 * @returns How it ended, or `null` while it goes on
 */
export function modeOutcome(mode: TModeId, seconds: number, cleared: number): TNullable<TOutcome> {
  if (mode === "clock" && seconds >= MODE_RULES.clockSeconds) {
    return "timeUp";
  }

  if (mode === "target" && cleared >= MODE_RULES.targetRound) {
    return "held";
  }

  return null;
}

/**
 * Gets the seconds left on a run against the clock.
 *
 * @param mode The mode
 * @param seconds The seconds the run has lasted
 * @returns The seconds left, or `null` for a mode without a clock
 */
export function timeLeft(mode: TModeId, seconds: number): TNullable<number> {
  return mode === "clock" ? Math.max(0, MODE_RULES.clockSeconds - seconds) : null;
}
