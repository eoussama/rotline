import type { TNullable } from "@eoussama/core";
import type { TModeId } from "../content/modes";

import { MODE_RULES } from "../content/modes";



/**
 * How a run ended: the player fell, the clock ran out, the target round was held, the player got away or
 * everyone else did, or they made it through a race or ran out of time in it.
 */
export type TOutcome = "fell" | "timeUp" | "held" | "escaped" | "left" | "finished" | "late";

/**
 * The ways a run ends that are worth cheering.
 */
const WON: ReadonlySet<TOutcome> = new Set<TOutcome>(["held", "escaped", "finished"]);

/**
 * Checks whether a run ended well.
 *
 * @param outcome How it ended
 * @returns Whether it did
 */
export function isWon(outcome: TOutcome): boolean {
  return WON.has(outcome);
}

/**
 * Checks whether a run's mode has ended it: against the clock once time is up, at the target round once
 * it's cleared, or once the boat out of town is gone. Survival only ends when the player falls.
 *
 * @param mode The mode
 * @param seconds The seconds the run has lasted
 * @param cleared The last round cleared, or 0 for none
 * @param away Whether the player got away by boat
 * @returns How it ended, or `null` while it goes on
 */
export function modeOutcome(mode: TModeId, seconds: number, cleared: number, away = false): TNullable<TOutcome> {
  if (mode === "clock" && seconds >= MODE_RULES.clockSeconds) {
    return "timeUp";
  }

  if (mode === "target" && cleared >= MODE_RULES.targetRound) {
    return "held";
  }

  if (mode === "escape" && away) {
    return "escaped";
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
