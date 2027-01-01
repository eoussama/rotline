import type { TQuickKind } from "../net/rooms-protocol";
import type { TSetup } from "../net/session";

import { VERSUS_MODES } from "../content/modes";
import { USUAL_CAR } from "../content/vehicles";
import { USUAL_MATCH } from "../content/versus";
import { MOST_SEATS } from "./turn";
import { pairingsOf } from "./versus";



/**
 * How strangers brought together get going by themselves, in seconds: how long they wait for more once there's
 * someone to play with, and with every seat taken, and how long they have between one run and the next.
 */
const WAITS = { more: 15, full: 5, again: 20 } as const;

/**
 * Settles what strangers play next: all together it's survival, and against each other the modes take turns, as
 * do who's with whom and the town.
 *
 * @param kind Whether they play together or against each other
 * @param players How many there are
 * @param played How many times they've played so far
 * @returns What's up next
 */
export function quickSetup(kind: TQuickKind, players: number, played: number): TSetup {
  // Two against one is no match for strangers.
  const modes = VERSUS_MODES.filter(mode => mode !== "teams" || players === MOST_SEATS);

  return {
    mode: kind === "coop" ? "survival" : modes[played % modes.length] ?? "deathmatch",
    threat: 0,
    seed: "",
    match: { ...USUAL_MATCH, pairing: played % pairingsOf(players) },
    car: USUAL_CAR,
    off: [],
  };
}

/**
 * How long strangers wait before they play, from the moment there's someone to play with, or from the last run's
 * end.
 *
 * @param players How many there are
 * @param played Whether they've just played
 * @returns The seconds
 */
export function quickWait(players: number, played: boolean): number {
  return played ? WAITS.again : players >= MOST_SEATS ? WAITS.full : WAITS.more;
}
