import type { TNullable } from "@eoussama/core";
import type { TCallId } from "../content/calls";
import type { TStanding } from "./downs";

import { TEAM_CALLS } from "../content/calls";



/**
 * What a player is calling to their team.
 */
export interface TTeamCall {
  readonly id: TCallId;
  /** Seconds it still shows */
  readonly left: number;
}

/**
 * How long a call has to have shown before the next one, in seconds, so they can't be strung together.
 */
const APART = 1.2;

/**
 * How long after a teammate got them up a player's call is their thanks, in seconds.
 */
export const GRATEFUL = 6;

/**
 * What a player's call says, which follows from how they are.
 *
 * @param standing Whether they're up
 * @param grateful Seconds left to thank whoever got them up
 * @returns The call, or `null` for one who's out
 */
export function callFor(standing: TStanding, grateful: number): TNullable<TCallId> {
  switch (standing.state) {
    case "up":
      return grateful > 0 ? "thanks" : "here";

    case "down":
      return "help";

    case "out":
      return null;
  }
}

/**
 * Whether a player can call again.
 *
 * @param calling What they're calling, if anything
 * @returns Whether they can
 */
export function canCall(calling: TNullable<TTeamCall>): boolean {
  return !calling || TEAM_CALLS[calling.id].seconds - calling.left >= APART;
}

/**
 * Starts a call.
 *
 * @param id The call
 * @returns It, just called
 */
export function startCall(id: TCallId): TTeamCall {
  return { id, left: TEAM_CALLS[id].seconds };
}

/**
 * Lets time go by for a call.
 *
 * @param calling The call, if there's one
 * @param seconds How long
 * @returns What's left of it, or `null` once it's over
 */
export function fadeCall(calling: TNullable<TTeamCall>, seconds: number): TNullable<TTeamCall> {
  return calling && calling.left > seconds ? { ...calling, left: calling.left - seconds } : null;
}
