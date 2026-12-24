import type { TNullable } from "@eoussama/core";



/**
 * Where a player stands in a run with others: up and fighting, down and bleeding out while a teammate can
 * still help them up, or out, until the next round brings them back.
 */
export type TStanding
  = | { readonly state: "up" }
    | { readonly state: "down"; readonly bleed: number; readonly helped: number }
    /** They're due once a round that began brings them back, as soon as anyone stands for them to turn up beside */
    | { readonly state: "out"; readonly due?: boolean };

/**
 * How downs work: seconds to bleed out, seconds a teammate holds use to help them up, the share of health
 * they come back with, and how many seconds nothing can touch them then.
 */
export interface TDownRules {
  readonly bleed: number;
  readonly help: number;
  readonly keep: number;
  readonly guard: number;
}

/**
 * Up and fighting.
 */
export const UP: TStanding = { state: "up" };

/**
 * How someone down fares, as shares: what's left of their time, and how far along helping them up is.
 *
 * @param standing Whether they're down
 * @param rules How long it all takes
 * @returns The shares, or `null` for anyone who isn't down
 */
export function downShares(standing: TStanding, rules: TDownRules): TNullable<{ readonly left: number; readonly helped: number }> {
  return standing.state === "down" ? { left: standing.bleed / rules.bleed, helped: standing.helped / rules.help } : null;
}

/**
 * Goes down: bleeding out, no one helping yet.
 *
 * @param rules How downs work
 * @returns Where they stand
 */
export function goDown(rules: TDownRules): TStanding {
  return { state: "down", bleed: rules.bleed, helped: 0 };
}

/**
 * Advances a downed player: a teammate holding use beside them helps them up a little more, while the
 * bleeding waits; let go, and it starts over and the bleeding goes on, until it runs out.
 *
 * @param standing Where they stand
 * @param seconds The time passed
 * @param helped Whether a teammate is helping them up
 * @param rules How downs work
 * @returns Where they stand now, and whether they just got up
 */
export function stepDown(standing: TStanding, seconds: number, helped: boolean, rules: TDownRules): { readonly standing: TStanding; readonly up: boolean } {
  if (standing.state !== "down") {
    return { standing, up: false };
  }

  if (helped) {
    const share = standing.helped + seconds;

    return share >= rules.help ? { standing: UP, up: true } : { standing: { ...standing, helped: share }, up: false };
  }

  const bleed = standing.bleed - seconds;

  return { standing: bleed <= 0 ? { state: "out" } : { state: "down", bleed, helped: 0 }, up: false };
}
