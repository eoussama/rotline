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
 * A combo length worth calling out, and what to call it.
 */
export interface TComboCall {
  readonly kills: number;
  readonly name: string;
}

/**
 * Something called out over the game: what, a line under it such as the kills it counts, how big
 * a moment it is, from 0 up, and a count that changes with every call, so the same call made again
 * plays its entrance again.
 */
export interface TCallout {
  readonly name: string;
  readonly detail: TNullable<string>;
  readonly tier: number;
  /** Its color, as CSS, or `null` for its tier's */
  readonly color: TNullable<string>;
  readonly id: number;
  /** Whether it's on its way off the screen */
  readonly leaving: boolean;
}

/**
 * Finds the call a combo just earned: the biggest one it passed with its last kills.
 *
 * @param calls The calls, from the smallest combo up
 * @param before The combo before the kills
 * @param after The combo after them
 * @returns The call, or `null` if none was passed
 */
export function comboCall<T extends TComboCall>(calls: readonly T[], before: number, after: number): TNullable<T> {
  return calls.findLast(call => call.kills > before && call.kills <= after) ?? null;
}

/**
 * A burst of kills: when the latest landed, and the biggest call it has made since kills last let up.
 */
export interface TBurst {
  readonly kills: readonly number[];
  readonly called: number;
}

/**
 * No kills lately.
 */
export const QUIET: TBurst = { kills: [], called: 0 };

/**
 * Counts a kill into a burst: the kills within the window before it count, and the burst calls out
 * each bigger call it reaches, once, until kills let up and it starts over.
 *
 * @param burst The burst so far
 * @param now When the kill landed, in seconds
 * @param window Seconds kills count toward a burst
 * @param calls The calls, from the smallest burst up
 * @returns The burst with the kill, and the call it just reached, if any
 */
export function countBurst<T extends TComboCall>(burst: TBurst, now: number, window: number, calls: readonly T[]): { readonly burst: TBurst; readonly call: TNullable<T> } {
  const recent = burst.kills.filter(at => now - at <= window);
  const kills = [...recent, now];
  // Once kills let up, the next burst is called from the start again.
  const called = recent.length === 0 ? 0 : burst.called;
  const call = comboCall(calls, called, kills.length);

  return { burst: { kills, called: call?.kills ?? called }, call };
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

/**
 * Eases a value toward a target like a critically damped spring: quick to start, slowing as it
 * arrives, never overshooting a target that holds still, and the same at any frame rate.
 *
 * @param current The value now
 * @param target Where it's heading
 * @param velocity How fast it's moving now
 * @param smoothTime Roughly how many seconds it takes to arrive
 * @param seconds The frame time
 * @returns The new value and velocity
 */
export function smoothDamp(current: number, target: number, velocity: number, smoothTime: number, seconds: number): { readonly value: number; readonly velocity: number } {
  if (seconds <= 0) {
    return { value: current, velocity };
  }

  const omega = 2 / Math.max(smoothTime, 1e-4);
  const x = omega * seconds;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const pull = (velocity + omega * change) * seconds;

  return { value: target + (change + pull) * decay, velocity: (velocity - omega * pull) * decay };
}

/**
 * Eases a point toward a target like {@link smoothDamp}, on both axes.
 *
 * @param current The point now
 * @param target Where it's heading
 * @param velocity How fast it's moving now
 * @param smoothTime Roughly how many seconds it takes to arrive
 * @param seconds The frame time
 * @returns The new point and velocity
 */
export function smoothDampVec(current: TVec, target: TVec, velocity: TVec, smoothTime: number, seconds: number): { readonly value: TVec; readonly velocity: TVec } {
  const x = smoothDamp(current.x, target.x, velocity.x, smoothTime, seconds);
  const y = smoothDamp(current.y, target.y, velocity.y, smoothTime, seconds);

  return { value: { x: x.value, y: y.value }, velocity: { x: x.velocity, y: y.velocity } };
}

/**
 * Zooms the camera by a scroll: each pixel scrolled multiplies the zoom a little, so steps feel
 * the same zoomed in or out, kept within limits.
 *
 * @param zoom The zoom now
 * @param scrolled How far was scrolled toward zooming in, in pixels; negative zooms out
 * @param perPixel How much each pixel zooms
 * @param least The farthest out it goes
 * @param most The farthest in it goes
 * @returns The new zoom
 */
export function zoomBy(zoom: number, scrolled: number, perPixel: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, zoom * Math.exp(scrolled * perPixel)));
}

/**
 * How hard the screen flashes red for a wound: a fresh hit flashes at least a base amount, more
 * for heavier hits, never less than a flash still fading.
 *
 * @param flash The flash now, from 0 to 1
 * @param damage The wound's damage
 * @param base The flash for the lightest hit
 * @param perPoint How much more each point of damage adds
 * @returns The new flash, at most 1
 */
export function hurtFlash(flash: number, damage: number, base: number, perPoint: number): number {
  return Math.min(1, Math.max(flash, base + damage * perPoint));
}

/**
 * How badly the player is hurt, for the screen to show it: nothing above one share of health,
 * fully at or below another, easing in between.
 *
 * @param share The share of health left, from 0 to 1
 * @param from The share where it starts showing
 * @param to The share where it shows fully
 * @returns How badly, from 0 to 1
 */
export function woundedness(share: number, from: number, to: number): number {
  const amount = Math.min(1, Math.max(0, (from - share) / (from - to)));

  return amount * amount * (3 - 2 * amount);
}

/**
 * Gets how much of something the player's light shows in the dark, by how far it is from them:
 * all of it up close, fading out to none at the light's edge, easing in between.
 *
 * @param distance How far it is
 * @param from The distance it starts fading at
 * @param to The distance it's gone by
 * @returns How much shows, from 0 to 1
 */
export function litShare(distance: number, from: number, to: number): number {
  const amount = Math.min(1, Math.max(0, (to - distance) / (to - from)));

  return amount * amount * (3 - 2 * amount);
}

/**
 * Rolls a shown count up toward the real one, as a till does: quickly at first, slowing as it
 * nears, and landing on it exactly rather than creeping forever.
 *
 * @param shown The count shown now
 * @param target The real count
 * @param seconds The time passed
 * @param rate How fast it rolls: the share of the way left it covers is `1 - e^(-rate * seconds)`
 * @returns The count to show
 */
export function rollToward(shown: number, target: number, seconds: number, rate: number): number {
  const next = target - (target - shown) * Math.exp(-rate * Math.max(0, seconds));

  return Math.abs(target - next) < 1 ? target : next;
}

/**
 * How a body squashes as a blow lands and springs back: wide and short at first, then overshooting
 * tall and thin, settling as it goes, and at rest once its time is up.
 *
 * @param age Seconds since the blow
 * @param seconds How long the spring lasts
 * @param amount How far it squashes at first, as a share of its size
 * @returns The scale on each axis, 1 at rest
 */
export function squash(age: number, seconds: number, amount: number): TVec {
  if (age >= seconds || age < 0 || amount <= 0) {
    return { x: 1, y: 1 };
  }

  const share = age / seconds;
  const swing = amount * (1 - share) * (1 - share) * Math.cos(share * Math.PI * 2.5);

  return { x: 1 + swing, y: 1 - swing * 0.8 };
}

/**
 * A heartbeat: so many cycles a second, each with a beat at its start and the others at shares of
 * the cycle after it, such as the second of a pair.
 */
export interface THeartbeat {
  readonly rate: number;
  readonly beats: readonly number[];
}

/**
 * Finds the heartbeats that fell between two moments, so a sound can land on each beat the screen
 * pulses to.
 *
 * @param heart The heartbeat
 * @param from The clock before, in seconds
 * @param to The clock now, in seconds
 * @returns Which of its beats fell after the first moment, up to the second, by their place in the cycle
 */
export function beatsBetween(heart: THeartbeat, from: number, to: number): number[] {
  return heart.beats.flatMap((at, index) => (Math.floor(from * heart.rate - at) < Math.floor(to * heart.rate - at) ? [index] : []));
}
