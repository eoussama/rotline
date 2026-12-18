import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";



/**
 * Adds screen shake. Shake is kept as trauma, from 0 to 1, which hits pile onto and time drains.
 *
 * @param trauma The trauma now
 * @param amount How much the hit adds
 * @returns The new trauma, at most 1
 */
export function addTrauma(trauma: number, amount: number): number {
  return Math.min(1, trauma + Math.max(0, amount));
}

/**
 * Kicks the screen, as a gun's recoil does: the trauma rises to the kick but never piles up, so a
 * fast gun shakes as hard as one shot of it, not harder the longer it fires.
 *
 * @param trauma The trauma now
 * @param amount The kick
 * @returns The new trauma
 */
export function kickTrauma(trauma: number, amount: number): number {
  return Math.min(1, Math.max(trauma, amount));
}

/**
 * Drains trauma over time.
 *
 * @param trauma The trauma now
 * @param seconds The time passed
 * @param rate Trauma drained per second
 * @returns The new trauma
 */
export function decayTrauma(trauma: number, seconds: number, rate: number): number {
  return Math.max(0, trauma - rate * seconds);
}

/**
 * How far trauma moves the camera at a moment. The offset grows with the square of trauma, so small
 * hits barely nudge and big ones rattle, and wanders smoothly instead of jumping each frame.
 *
 * @param trauma The trauma
 * @param time A clock in seconds, which the shake wanders along
 * @param maxOffset The offset at full trauma, in world units
 * @param frequency How fast the shake wanders
 * @returns The camera offset
 */
export function shakeOffset(trauma: number, time: number, maxOffset: number, frequency: number): TVec {
  const reach = maxOffset * trauma * trauma;
  const phase = time * frequency;
  // Two sines at unrelated rates make a wobble that never visibly repeats.
  const wobble = (offset: number): number => (Math.sin(phase + offset) + Math.sin(phase * 2.31 + offset * 1.7)) / 2;

  return { x: reach * wobble(0), y: reach * wobble(4.1) };
}

/**
 * The trauma one shot adds: heavier guns kick harder.
 *
 * @param damage One pellet's damage
 * @param pellets Pellets per shot
 * @param perDamage Trauma per point of damage the whole shot deals
 * @param most The most one shot adds
 * @returns The trauma
 */
export function shotTrauma(damage: number, pellets: number, perDamage: number, most: number): number {
  return Math.min(most, damage * pellets * perDamage);
}

/**
 * Starts a hit-stop: a moment the world nearly freezes so a big hit lands. A longer one already
 * running is kept.
 *
 * @param hold Seconds of hit-stop left
 * @param seconds The new hit-stop's length
 * @returns Seconds of hit-stop left
 */
export function holdFor(hold: number, seconds: number): number {
  return Math.max(hold, seconds);
}

/**
 * How much game time passes in a frame, slowed while a hit-stop holds.
 *
 * @param seconds The frame time
 * @param hold Seconds of hit-stop left
 * @param slow How fast the world runs during a hit-stop, such as 0.05
 * @returns The game time
 */
export function heldSeconds(seconds: number, hold: number, slow: number): number {
  return hold > 0 ? seconds * slow : seconds;
}

/**
 * A combo length worth calling out, and what to call it.
 */
export interface TComboCall {
  readonly kills: number;
  readonly name: string;
}

/**
 * Finds the call a combo just earned: the biggest one it passed with its last kills.
 *
 * @param calls The calls, from the smallest combo up
 * @param before The combo before the kills
 * @param after The combo after them
 * @returns The call, or `null` if none was passed
 */
export function comboCall(calls: readonly TComboCall[], before: number, after: number): TNullable<TComboCall> {
  return calls.findLast(call => call.kills > before && call.kills <= after) ?? null;
}

/**
 * A damage number floating over a zombie.
 */
export interface TDamageNumber {
  /** The damage it shows, in game units */
  readonly amount: number;
  /** Seconds since the last hit it counts */
  readonly age: number;
}

/**
 * Counts a hit into a zombie's damage number. Hits in quick succession, such as a shotgun's
 * pellets or a fast gun's stream, add up into one number instead of a pile.
 *
 * @param number The zombie's number, or `null`
 * @param amount The hit's damage
 * @param window Seconds after a hit that the next one still adds to its number
 * @returns The number to show
 */
export function stackDamage(number: TNullable<TDamageNumber>, amount: number, window: number): TDamageNumber {
  return number && number.age < window ? { amount: number.amount + amount, age: 0 } : { amount, age: 0 };
}

/**
 * Turns damage into the number shown: game damage is counted in pistol hits, which read better
 * scaled up.
 *
 * @param amount The damage
 * @param scale What a pistol hit shows as
 * @returns The shown number, at least 1
 */
export function shownDamage(amount: number, scale: number): number {
  return Math.max(1, Math.round(amount * scale));
}
