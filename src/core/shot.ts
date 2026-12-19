import type { TNullable } from "@eoussama/core";
import type { TGrid } from "./grid";
import type { TRandom } from "./random";
import type { TVec } from "./vec";
import { isDefined } from "@eoussama/core";

import { hitsWall } from "./collision";
import { dot, length, normalize, sub } from "./vec";



/**
 * Where a traced shot ended up this frame.
 */
export interface TShotResult<T> {
  /** The shot's position after moving */
  readonly position: TVec;
  /** The target it struck, if any */
  readonly hit?: T;
  /** Whether a wall stopped it */
  readonly blocked: boolean;
}

/**
 * Moves a shot along a straight line in small steps, stopping at the first wall or target, so
 * fast shots cannot skip past thin targets between frames.
 *
 * @param grid The map grid, whose walls stop shots
 * @param from Where the shot is
 * @param direction Its unit direction
 * @param distance How far it travels this frame
 * @param maxStep The longest step between checks
 * @param findTarget Returns the target at a position, or `null`
 * @param stops Whether something else stops it at a position, as a wall would
 * @returns Where the shot ended up and what stopped it
 */
export function traceShot<T>(
  grid: TGrid,
  from: TVec,
  direction: TVec,
  distance: number,
  maxStep: number,
  findTarget: (position: TVec) => TNullable<T>,
  stops: (position: TVec) => boolean = () => false,
): TShotResult<T> {
  const steps = Math.max(1, Math.ceil(distance / maxStep));
  const step = distance / steps;
  let position = from;

  for (let count = 1; count <= steps; count++) {
    position = { x: from.x + direction.x * step * count, y: from.y + direction.y * step * count };

    if (hitsWall(grid, position) || stops(position)) {
      return { position, blocked: true };
    }

    const hit = findTarget(position);

    if (isDefined(hit)) {
      return { position, hit, blocked: false };
    }
  }

  return { position, blocked: false };
}

/**
 * Turns a shot from the muzzle toward the exact point aimed at, so it lands there rather than
 * flying parallel to the aim from a muzzle held off to one side. Without a point, or with one too
 * close or behind the muzzle to aim at, it keeps the aim's direction.
 *
 * @param muzzle Where the barrel ends
 * @param aim The aim direction, a unit vector
 * @param target The point aimed at, if known, such as under the mouse
 * @param closest The nearest a point can be to aim at, in world units
 * @returns The shot's direction, a unit vector
 */
export function aimFrom(muzzle: TVec, aim: TVec, target: TNullable<TVec>, closest: number): TVec {
  if (!isDefined(target)) {
    return aim;
  }

  const toward = sub(target, muzzle);

  // Too near, or so far off the aim that the muzzle is past it: aim as the body does.
  return length(toward) < closest || dot(normalize(toward), aim) < 0.5 ? aim : normalize(toward);
}

/**
 * Widens a gun's spread with a shot, as recoil throws the aim off, up to a limit.
 *
 * @param recoil How far the spread is thrown off now, in radians
 * @param kick How far one shot throws it
 * @param most The farthest it goes
 * @returns The new recoil
 */
export function kickRecoil(recoil: number, kick: number, most: number): number {
  return Math.min(most, recoil + kick);
}

/**
 * Lets recoil settle back toward a steady aim.
 *
 * @param recoil How far the spread is thrown off now, in radians
 * @param seconds The frame time
 * @param rate How fast it settles: higher is quicker
 * @returns The new recoil
 */
export function settleRecoil(recoil: number, seconds: number, rate: number): number {
  return recoil * Math.exp(-rate * seconds);
}

/**
 * Spreads a shot's pellets around the aim. Several pellets fan out evenly across the spread, each
 * nudged a little; a single pellet strays anywhere within it.
 *
 * @param aim The aim direction
 * @param pellets How many pellets the shot fires
 * @param spread How far pellets stray from the aim either way, in radians
 * @param random The random generator
 * @returns A unit direction for each pellet
 */
export function spreadShot(aim: TVec, pellets: number, spread: number, random: TRandom): TVec[] {
  const base = Math.atan2(aim.y, aim.x);

  return Array.from({ length: pellets }, (_, index) => {
    const fan = pellets === 1 ? 0 : -spread + (2 * spread * index) / (pellets - 1);
    const jitter = (random() * 2 - 1) * (pellets === 1 ? spread : spread / pellets);
    const angle = base + fan + jitter;

    return { x: Math.cos(angle), y: Math.sin(angle) };
  });
}

/**
 * Advances a held trigger: fires each time the cooldown runs out, carrying the remainder over so
 * fire rates between frame lengths still come out right on average. A released trigger, or a
 * shot that couldn't fire (such as an empty magazine), leaves the gun ready to fire at once.
 *
 * @param cooldown Seconds until the next shot; zero or less when ready
 * @param held Whether the trigger is held
 * @param interval Seconds between shots
 * @param seconds The frame time
 * @param shoot Fires one shot and returns whether it went off
 * @returns The new cooldown
 */
export function stepTrigger(cooldown: number, held: boolean, interval: number, seconds: number, shoot: () => boolean): number {
  let left = cooldown - seconds;

  if (!held) {
    return Math.max(left, 0);
  }

  while (left <= 0) {
    if (!shoot()) {
      return 0;
    }

    left += interval;
  }

  return left;
}
