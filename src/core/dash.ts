import type { TVec } from "./vec";

import { length, normalize, ZERO } from "./vec";



/**
 * How the dash works, in seconds and as a multiple of walking speed.
 */
export interface TDashRules {
  /** How long a dash lasts */
  readonly seconds: number;
  /** How much faster than walking it goes */
  readonly speed: number;
  /** How long from its start nothing can hurt the dasher */
  readonly untouchable: number;
  /** How long after one dash before the next */
  readonly cooldown: number;
}

/**
 * A dash under way, or none, and how long until the next can start.
 */
export interface TDash {
  /** Seconds of dash left, 0 when not dashing */
  readonly left: number;
  /** Seconds until the next dash can start */
  readonly cooldown: number;
  /** The way it goes, a unit vector */
  readonly direction: TVec;
}

/**
 * Not dashing, and ready to.
 */
export const READY: TDash = { left: 0, cooldown: 0, direction: ZERO };

/**
 * Starts a dash the way given, if the last one has cooled down and there's a way to go.
 *
 * @param dash The dash now
 * @param direction The way to dash
 * @param rules The dash's rules
 * @returns The dash, started or as it was
 */
export function startDash(dash: TDash, direction: TVec, rules: TDashRules): TDash {
  if (dash.cooldown > 0 || length(direction) === 0) {
    return dash;
  }

  return { left: rules.seconds, cooldown: rules.seconds + rules.cooldown, direction: normalize(direction) };
}

/**
 * Runs a dash and its cooldown down.
 *
 * @param dash The dash
 * @param seconds The time passed
 * @returns The dash
 */
export function stepDash(dash: TDash, seconds: number): TDash {
  return { ...dash, left: Math.max(0, dash.left - seconds), cooldown: Math.max(0, dash.cooldown - seconds) };
}

/**
 * Checks whether the dash is early enough that nothing can hurt the dasher.
 *
 * @param dash The dash
 * @param rules The dash's rules
 * @returns Whether they can't be hurt
 */
export function untouchable(dash: TDash, rules: TDashRules): boolean {
  return dash.left > 0 && rules.seconds - dash.left < rules.untouchable;
}

/**
 * How much of the dash is left, for effects that fade with it.
 *
 * @param dash The dash
 * @param rules The dash's rules
 * @returns From 1, just started, to 0, over or not dashing
 */
export function dashLeft(dash: TDash, rules: TDashRules): number {
  return rules.seconds > 0 ? Math.min(1, dash.left / rules.seconds) : 0;
}

/**
 * How ready the next dash is, for the HUD.
 *
 * @param dash The dash
 * @param rules The dash's rules
 * @returns From 0, just dashed, to 1, ready
 */
export function dashReadiness(dash: TDash, rules: TDashRules): number {
  return 1 - Math.min(1, dash.cooldown / (rules.seconds + rules.cooldown));
}
