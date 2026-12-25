import type { TNullable } from "@eoussama/core";
import type { TGrid } from "./grid";
import type { TRandom } from "./random";
import type { TVec } from "./vec";
import { isDefined } from "@eoussama/core";

import { hitsWall } from "./collision";
import { closest, distance, dot, length, normalize, rotate, sub, wayOf } from "./vec";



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
 * @param grid The map grid, whose walls stop shots, or `null` to go by `stops` alone
 * @param from Where the shot is
 * @param direction Its unit direction
 * @param distance How far it travels this frame
 * @param maxStep The longest step between checks
 * @param findTarget Returns the target at a position, or `null`
 * @param stops Whether something else stops it at a position, as a wall would
 * @returns Where the shot ended up and what stopped it
 */
export function traceShot<T>(
  grid: TNullable<TGrid>,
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

    if ((isDefined(grid) && hitsWall(grid, position)) || stops(position)) {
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
 * How far apart the ground under a shot is checked, up to where it's drawn: less than anything big
 * is deep.
 */
const COLUMN_STEP = 8;

/**
 * What a shot flies into, from the ground up. A gun is drawn held up over its shooter's feet, so
 * right up against a car or a wall its muzzle is drawn over it. A shot fired from there flies out
 * over it, stopped only where the ground under the shot is solid, until it's clear of it; from then
 * on, like any other shot, it's stopped where it's drawn.
 */
export class ShotPath {
  /** The covers it flies past, by index, as its shooter stands behind them */
  readonly past: ReadonlySet<number>;
  /** The big prop its shooter rides, such as a car, which it flies past wherever it stands, or `null` */
  readonly ridden: TNullable<number>;
  readonly #solid: (position: TVec) => boolean;
  /** How far the ground under the shot is below where it's drawn, while it flies out over something */
  #lift: number;

  /**
   * Starts a shot's path.
   *
   * @param from Where it's fired from, as drawn
   * @param feet Where whoever fires it stands
   * @param solid Whether something stops shots at a point
   * @param past The covers it flies past, by index
   * @param ridden The big prop its shooter rides, which `solid` leaves out, or `null`
   */
  constructor(from: TVec, feet: TVec, solid: (position: TVec) => boolean, past: ReadonlySet<number> = new Set(), ridden: TNullable<number> = null) {
    this.past = past;
    this.ridden = ridden;
    this.#solid = solid;
    this.#lift = solid(from) ? Math.max(0, feet.y - from.y) : 0;
  }

  /**
   * Checks whether the shot would be stopped at a point, as high as it flies now.
   *
   * @param position The point, as drawn
   * @returns Whether it would
   */
  blockedAt(position: TVec): boolean {
    return this.#solid(this.ground(position));
  }

  /**
   * Finds the ground under the shot at a point, as high as it flies now.
   *
   * @param position The point, as drawn
   * @returns The ground, which is the same point but for a shot flying out over something
   */
  ground(position: TVec): TVec {
    return { x: position.x, y: position.y + this.#lift };
  }

  /**
   * Takes the shot on to a point.
   *
   * @param position The point, as drawn
   * @returns Whether it's stopped there
   */
  reach(position: TVec): boolean {
    if (this.#lift > 0 && !this.#over(position)) {
      this.#lift = 0;
    }

    return this.blockedAt(position);
  }

  /**
   * Checks whether the shot is still over something: anything solid between where it's drawn and
   * the ground under it.
   *
   * @param position Where it's drawn
   * @returns Whether it is
   */
  #over(position: TVec): boolean {
    for (let down = 0; down < this.#lift; down += COLUMN_STEP) {
      if (this.#solid({ x: position.x, y: position.y + down })) {
        return true;
      }
    }

    return false;
  }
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

    return wayOf(angle);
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

/**
 * Turns a shot off whatever stopped it, as a ricochet: across the axis it ran into, or straight
 * back when it struck a corner head on.
 *
 * @param direction The way it flew, a unit vector
 * @param from Its last open point
 * @param into The point inside what stopped it
 * @param solid Whether a point is inside something that stops shots
 * @returns The way it flies on, a unit vector
 */
export function bounceDirection(direction: TVec, from: TVec, into: TVec, solid: (point: TVec) => boolean): TVec {
  const acrossX = solid({ x: into.x, y: from.y });
  const acrossY = solid({ x: from.x, y: into.y });

  // Neither step alone is blocked, only both together: it struck a corner, and comes straight back.
  if (acrossX === acrossY) {
    return { x: -direction.x, y: -direction.y };
  }

  return acrossX ? { x: -direction.x, y: direction.y } : { x: direction.x, y: -direction.y };
}

/**
 * Where a beam reached, and everything along it, in the order it passed them.
 */
export interface TBeamResult<T> {
  /** Where it ended: at what stopped it, or its full length */
  readonly end: TVec;
  /** The first point past that inside what stopped it, or `null` when nothing did */
  readonly stop: TNullable<TVec>;
  readonly hits: readonly T[];
}

/**
 * Traces a beam: an instant line that passes through every target along it until something
 * stops it, such as a rail gun's shot.
 *
 * @param from Where it starts
 * @param direction Its unit direction
 * @param reach How far it reaches
 * @param maxStep The longest step between checks
 * @param findTargets Lists the targets at a position
 * @param stops Whether something stops it at a position
 * @returns Where it ended and what it passed through
 */
export function traceBeam<T>(from: TVec, direction: TVec, reach: number, maxStep: number, findTargets: (position: TVec) => Iterable<T>, stops: (position: TVec) => boolean): TBeamResult<T> {
  const steps = Math.max(1, Math.ceil(reach / maxStep));
  const step = reach / steps;
  const hits = new Set<T>();
  let end = from;
  let stop: TNullable<TVec> = null;

  for (let count = 1; count <= steps; count++) {
    const position = { x: from.x + direction.x * step * count, y: from.y + direction.y * step * count };

    if (stops(position)) {
      stop = position;

      break;
    }

    end = position;

    for (const target of findTargets(position)) {
      hits.add(target);
    }
  }

  return { end, stop, hits: [...hits] };
}

/**
 * Spins a gun up while its trigger is held, and down when it's let go, twice as fast.
 *
 * @param spin How spun up it is, from 0 to 1
 * @param held Whether the trigger is held
 * @param seconds The frame time
 * @param spinUp Seconds from still to full speed
 * @returns How spun up it is now
 */
export function stepSpin(spin: number, held: boolean, seconds: number, spinUp: number): number {
  const change = seconds / Math.max(spinUp, 0.001);

  return Math.min(1, Math.max(0, held ? spin + change : spin - change * 2));
}

/**
 * The slowest a spinning gun fires, as a share of its full rate, just as it starts to turn.
 */
const SPIN_FLOOR = 0.25;

/**
 * Gets the seconds between a spinning gun's shots: slow as it starts, its full rate once spun up.
 *
 * @param interval Its seconds between shots at full speed
 * @param spin How spun up it is, from 0 to 1
 * @returns The seconds between shots now
 */
export function spinInterval(interval: number, spin: number): number {
  return interval / (SPIN_FLOOR + (1 - SPIN_FLOOR) * spin);
}

/**
 * A lobbed shell's flight: where it lands and how long it takes, aimed at a point but never past
 * its range or nearer than its least.
 */
export interface TShellFlight {
  readonly to: TVec;
  readonly seconds: number;
}

/**
 * Plans a lobbed shell's flight along the ground toward the point aimed at.
 *
 * @param from Where it's fired from
 * @param direction The way it's fired, a unit vector
 * @param target The point aimed at, if known
 * @param range How far it can reach, and the least it travels
 * @param range.least The least
 * @param range.most The most
 * @param speed How fast it crosses the ground
 * @returns Its flight
 */
export function shellFlight(from: TVec, direction: TVec, target: TNullable<TVec>, range: { readonly least: number; readonly most: number }, speed: number): TShellFlight {
  const wanted = isDefined(target) ? length(sub(target, from)) : range.most;
  const reach = Math.min(range.most, Math.max(range.least, wanted));

  return { to: { x: from.x + direction.x * reach, y: from.y + direction.y * reach }, seconds: reach / speed };
}

/**
 * Gets how high a lobbed shell is along its arc: off the ground at either end, highest halfway.
 *
 * @param progress How far along its flight it is, from 0 to 1
 * @param peak Its highest point
 * @returns Its height
 */
export function shellHeight(progress: number, peak: number): number {
  const clamped = Math.min(1, Math.max(0, progress));

  return 4 * peak * clamped * (1 - clamped);
}

/**
 * Picks the zombies a hit arcs on to: the nearest within reach of where it struck, nearest first.
 *
 * @param from Where the hit struck
 * @param candidates What it could arc to, each with where its body is
 * @param count The most it arcs to
 * @param reach How far it jumps
 * @returns The picked candidates
 */
export function chainTargets<T extends { readonly bodyCenter: TVec }>(from: TVec, candidates: readonly T[], count: number, reach: number): T[] {
  const left = new Set(candidates);
  const chain: T[] = [];

  for (let at = from; chain.length < count;) {
    const next = closest(left, candidate => distance(candidate.bodyCenter, at), reach)?.item;

    if (!next) {
      break;
    }

    chain.push(next);
    left.delete(next);
    at = next.bodyCenter;
  }

  return chain;
}

/**
 * Bends a shot's flight toward what it seeks, only so sharply.
 *
 * @param direction The way it flies, a unit vector
 * @param toward The way to what it seeks, a unit vector
 * @param most The most it can turn, in radians
 * @returns The way it flies on
 */
export function bendToward(direction: TVec, toward: TVec, most: number): TVec {
  const turn = Math.atan2(direction.x * toward.y - direction.y * toward.x, dot(direction, toward));

  return Math.abs(turn) <= most ? toward : rotate(direction, Math.sign(turn) * most);
}

/**
 * How a rocket gathers speed: the share of its full speed it leaves the tube at, and the seconds it
 * takes to reach the rest.
 */
const ROCKET = { start: 0.4, seconds: 0.45 } as const;

/**
 * Speeds a rocket up: it leaves the tube slowly, then gathers speed until it flies its fastest.
 *
 * @param speed How fast it flies now, 0 as it leaves the tube
 * @param fastest The fastest it flies
 * @param seconds The frame time
 * @returns How fast it flies next
 */
export function rocketSpeed(speed: number, fastest: number, seconds: number): number {
  return Math.min(fastest, Math.max(speed, fastest * ROCKET.start) + (fastest * (1 - ROCKET.start) * seconds) / ROCKET.seconds);
}
