import type { TDeed, TDeedId } from "../content/deeds";
import type { TRunStats } from "./run-stats";

import { DEED_IDS, DEEDS } from "../content/deeds";
import { inOrder } from "./words";



/**
 * What a player got done over all their runs, by deed: how much in all, or the best a single run came to.
 */
export type TDone = Readonly<Partial<Record<TDeedId, number>>>;

/**
 * Adds more to what a player got done.
 *
 * @param done What they got done so far
 * @param more What they did since
 * @returns It all
 */
export function addDone(done: TDone, more: TDone): TDone {
  const all: Partial<Record<TDeedId, number>> = { ...done };

  for (const id of DEED_IDS) {
    const [had = 0, added = 0] = [done[id], more[id]];

    if (added > 0) {
      all[id] = DEEDS[id].best ? Math.max(had, added) : had + added;
    }
  }

  return all;
}

/**
 * Counts what a run did toward everything there is to get done.
 *
 * @param done What the player got done so far
 * @param before The run's stats when they were last counted, or as it started
 * @param stats The run's stats now
 * @returns What they got done with it
 */
export function countDeeds(done: TDone, before: TRunStats, stats: TRunStats): TDone {
  return addDone(done, Object.fromEntries(DEED_IDS.map((id) => {
    const { of, best } = DEEDS[id];

    return [id, best ? of(stats) : of(stats) - of(before)];
  })));
}

/**
 * Finds how near a deed is to done.
 *
 * @param done What the player got done
 * @param deed The deed, or `null` for none
 * @returns How near, from 0 to 1, which is also what none is
 */
export function deedShare(done: TDone, deed: TDeed | null): number {
  return deed ? Math.min(1, (done[deed.id] ?? 0) / deed.target) : 1;
}

/**
 * What a deed asks, and how far along it is: in words, such as `12 / 40`, and from 0 to 1.
 */
export interface TDeedLine {
  readonly goal: string;
  readonly count: string;
  readonly share: number;
}

/**
 * Writes what a deed asks, and how far along it is.
 *
 * @param done What the player got done
 * @param deed The deed
 * @returns It
 */
export function deedLine(done: TDone, deed: TDeed): TDeedLine {
  const { id, target } = deed;
  const { goal, amount } = DEEDS[id];

  return { goal: goal(target), share: deedShare(done, deed), count: inOrder(`${amount(Math.min(target, Math.floor(done[id] ?? 0)))} / ${amount(target)}`) };
}
