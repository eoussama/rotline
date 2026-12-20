/**
 * Where a player stands in a run with others: up and fighting, down and bleeding out while a
 * partner can still pick them up, or out for good.
 */
export type TStanding
  = | { readonly state: "up" }
    | { readonly state: "down"; readonly bleed: number; readonly revive: number }
    | { readonly state: "out" };

/**
 * How downs work: seconds to bleed out, seconds a partner holds use to pick them up, and the
 * share of health they come back with.
 */
export interface TDownRules {
  readonly bleed: number;
  readonly revive: number;
  readonly keep: number;
}

/**
 * Up and fighting.
 */
export const UP: TStanding = { state: "up" };

/**
 * Goes down: bleeding out, no one picking them up yet.
 *
 * @param rules How downs work
 * @returns Where they stand
 */
export function goDown(rules: TDownRules): TStanding {
  return { state: "down", bleed: rules.bleed, revive: 0 };
}

/**
 * Advances a downed player: a partner holding use beside them picks them up a little more, while
 * the bleeding waits; let go, and the picking up starts over and the bleeding goes on, until it
 * runs out.
 *
 * @param standing Where they stand
 * @param seconds The time passed
 * @param reviving Whether a partner is picking them up
 * @param rules How downs work
 * @returns Where they stand now, and whether they were just picked up
 */
export function stepDown(standing: TStanding, seconds: number, reviving: boolean, rules: TDownRules): { readonly standing: TStanding; readonly revived: boolean } {
  if (standing.state !== "down") {
    return { standing, revived: false };
  }

  if (reviving) {
    const revive = standing.revive + seconds;

    return revive >= rules.revive ? { standing: UP, revived: true } : { standing: { ...standing, revive }, revived: false };
  }

  const bleed = standing.bleed - seconds;

  return { standing: bleed <= 0 ? { state: "out" } : { state: "down", bleed, revive: 0 }, revived: false };
}

/**
 * Checks whether a run is lost: no one is left standing.
 *
 * @param standings Where each player stands
 * @returns Whether every one is down or out
 */
export function noneStanding(standings: readonly TStanding[]): boolean {
  return standings.every(standing => standing.state !== "up");
}
