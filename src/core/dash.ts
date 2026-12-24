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
  /** How long after a dash before it's ready again */
  readonly cooldown: number;
}

/**
 * A dash under way, or none, and the dashes ready: one, or more with Footwork, each spent one
 * coming back in turn.
 */
export interface TDash {
  /** Seconds of dash left, 0 when not dashing */
  readonly left: number;
  /** How many dashes are ready */
  readonly charges: number;
  /** Seconds until the next spent dash is ready again, 0 with none spent */
  readonly refill: number;
  /** The way it goes, a unit vector */
  readonly direction: TVec;
}

/**
 * Not dashing, and ready to.
 */
export const READY: TDash = { left: 0, charges: 1, refill: 0, direction: ZERO };

/**
 * Finds how long a spent dash takes to come back: from its start, its length and its cooldown.
 *
 * @param rules The dash's rules
 * @returns The seconds
 */
function refillTime(rules: TDashRules): number {
  return rules.seconds + rules.cooldown;
}

/**
 * Starts a dash the way given, if one is ready, the last is over and there's a way to go.
 *
 * @param dash The dash now
 * @param direction The way to dash
 * @param rules The dash's rules
 * @returns The dash, started or as it was
 */
export function startDash(dash: TDash, direction: TVec, rules: TDashRules): TDash {
  if (dash.charges < 1 || dash.left > 0 || length(direction) === 0) {
    return dash;
  }

  return { left: rules.seconds, charges: dash.charges - 1, refill: dash.refill > 0 ? dash.refill : refillTime(rules), direction: normalize(direction) };
}

/**
 * Runs a dash down, and brings spent dashes back one after another, up to the most the dasher has.
 *
 * @param dash The dash
 * @param seconds The time passed
 * @param rules The dash's rules
 * @param most The most dashes ready at once
 * @returns The dash
 */
export function stepDash(dash: TDash, seconds: number, rules: TDashRules, most: number): TDash {
  const left = Math.max(0, dash.left - seconds);

  if (dash.charges >= most) {
    return { ...dash, left, charges: most, refill: 0 };
  }

  // One spent without a refill under way, such as when more were just granted, starts it now.
  let refill = (dash.refill > 0 ? dash.refill : refillTime(rules)) - seconds;
  let charges = dash.charges;

  while (refill <= 0 && charges < most) {
    charges += 1;
    refill += refillTime(rules);
  }

  return { ...dash, left, charges, refill: charges >= most ? 0 : refill };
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
 * Finds how much dashing there's left, for two devices to compare.
 *
 * @param dash The dash
 * @param rules The dash's rules
 * @param most The most dashes ready at once
 * @returns The dashes ready, and how far along the next one is
 */
export function dashWorth(dash: TDash, rules: TDashRules, most: number): number {
  return dash.charges >= most ? most : dash.charges + 1 - Math.min(1, (dash.refill > 0 ? dash.refill : refillTime(rules)) / refillTime(rules));
}

/**
 * Leaves so much dashing, whatever there was, and the dash under way as it is.
 *
 * @param dash The dash
 * @param worth The dashes to have ready, and how far along the next one is
 * @param rules The dash's rules
 * @param most The most dashes ready at once
 * @returns The dash
 */
export function withDashes(dash: TDash, worth: number, rules: TDashRules, most: number): TDash {
  const held = Math.min(most, Math.max(0, worth));
  const charges = Math.floor(held);

  return { ...dash, charges, refill: charges >= most ? 0 : (1 - (held - charges)) * refillTime(rules) };
}

/**
 * How ready each dash is, for the HUD: the ready ones full, the one coming back filling up, and
 * the rest empty.
 *
 * @param dash The dash
 * @param rules The dash's rules
 * @param most The most dashes ready at once
 * @returns Each dash's readiness, from 0, just spent, to 1, ready
 */
export function dashReadiness(dash: TDash, rules: TDashRules, most: number): number[] {
  return Array.from({ length: most }, (_, index) => {
    if (index < dash.charges) {
      return 1;
    }

    return index === dash.charges ? 1 - Math.min(1, dash.refill / refillTime(rules)) : 0;
  });
}
