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
