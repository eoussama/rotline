import type { TNullable } from "@eoussama/core";
import type { TModifierId } from "../content/modifiers";
import type { TOutcome } from "../core/modes";
import type { TCast } from "../core/roster";
import type { TRoundState } from "../core/rounds";

import { USUAL_CAST } from "../core/roster";
import { createRounds } from "../core/rounds";
import { DEV } from "../dev";
import { SETTINGS } from "../settings";



/**
 * What a run comes to for everyone in it, from its first round to its last. What it comes to for each player
 * is their seat's. Restarting replaces it whole.
 */
export interface TRun {
  seconds: number;
  rounds: TRoundState;
  /** The round it started at */
  first: number;
  roundStartedAt: number;
  /** When the title in the middle of the screen, such as a round's, came up */
  titledAt: number;
  /** When each kind of zombie first turns up, and which boss comes first */
  cast: TCast;
  /** Seconds to the next spawn, with zombies without end */
  endlessTimer: number;
  /** The last round cleared, for a target run */
  cleared: number;
  /** How the run ended, once it has */
  outcome: TOutcome;
  /** The modifier the round being fought comes with, or during a break the one the next round will */
  modifier: TNullable<TModifierId>;
  /** Whether the round's bounty has yet to be put on a zombie */
  bounty: boolean;
  /** Whether no one's left standing, which ends it unless they pay their way back */
  lost: boolean;
  /** Whether it has ended, and its summary is up */
  over: boolean;
  /** How many have been in it at once, at most, as this device saw it */
  crew: number;
}

/**
 * Creates a fresh run: the break before its first round.
 *
 * @returns The run
 */
export function createRun(): TRun {
  const { round: first } = DEV.options;

  return {
    seconds: 0,
    rounds: createRounds(SETTINGS.rounds.firstBreak, first - 1),
    first,
    roundStartedAt: -Infinity,
    titledAt: 0,
    cast: USUAL_CAST,
    endlessTimer: 0,
    cleared: 0,
    outcome: "fell",
    modifier: null,
    bounty: false,
    lost: false,
    over: false,
    crew: 1,
  };
}
