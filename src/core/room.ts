import type { TNullable } from "@eoussama/core";
import type { TGathering, TMember } from "../net/session";

import { isVersus } from "../content/modes";
import { SURVIVORS } from "../content/survivors";
import { MATCH } from "../content/versus";
import { sidesOf } from "./versus";



/**
 * Puts those in a room on the two sides they'd be on.
 *
 * @param members Who's in it
 * @param pairing Which of the ways to pair them up
 * @returns The side of each, by their seat
 */
export function sidesIn(members: readonly TMember[], pairing: number): ReadonlyMap<number, number> {
  return sidesOf(members.map(({ seat }) => seat).toSorted((one, other) => one - other), true, pairing);
}

/**
 * Says who'd be with whom, and against whom.
 *
 * @param members Who's in the room
 * @param pairing Which of the ways to pair them up
 * @returns The names on either side
 */
export function sidesText(members: readonly TMember[], pairing: number): readonly [string, string] {
  const sides = sidesIn(members, pairing);
  const namesOn = (side: number): string => members.filter(({ seat }) => sides.get(seat) === side).map(({ survivor, seat }) => {
    const same = members.filter(other => other.survivor === survivor);

    return same.length > 1 ? `${SURVIVORS[survivor].name} ${same.findIndex(other => other.seat === seat) + 1}` : SURVIVORS[survivor].name;
  }).join(" + ");

  return [namesOn(0), namesOn(1)];
}

/**
 * Whether what's up next in a room is a match with nobody there yet to play it against.
 *
 * @param gathering The room, or `null` for none
 * @returns Whether it is
 */
export function lacksRivals(gathering: TNullable<TGathering>): boolean {
  return gathering !== null && isVersus(gathering.setup.mode) && gathering.members.length < MATCH.players;
}
