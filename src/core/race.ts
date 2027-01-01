import type { TNullable } from "@eoussama/core";
import type { TOutcome } from "./modes";

import { RACE, RACE_POINTS } from "../content/race";



/**
 * Where a race is: everyone lined up, on, or over.
 */
export type TRacePhase = "ready" | "on" | "over";

/**
 * How a race stands.
 */
export interface TRace {
  readonly phase: TRacePhase;
  /** Seconds till they're off, then those left on the clock */
  readonly timer: number;
  /** How many checkpoints anyone got to, the finish among them */
  readonly reached: number;
  /** The seats of those who got home, in the order they did */
  readonly home: readonly number[];
}

/**
 * How one of its racers does.
 */
export interface TRacer {
  /** How many checkpoints they got through, the finish among them */
  readonly passed: number;
  /** Seconds their wheels are still held, back at the last of them */
  readonly held: number;
  /** Seconds they've been down for */
  readonly down: number;
  /** How many times they've been put back there */
  readonly backs: number;
}

/**
 * What happened to a race: they're off, or it's over.
 */
export type TRaceEvent = "off" | "over";

/**
 * A race everyone's lined up for.
 */
export const LINED_UP: TRace = { phase: "ready", timer: RACE.ready, reached: 0, home: [] };

/**
 * A racer at the start.
 */
export const AT_START: TRacer = { passed: 0, held: 0, down: 0, backs: 0 };

/**
 * Works out how long a leg may take.
 *
 * @param far How long it is, over the ground, in world units
 * @param top How fast the cars go at most, in world units a second
 * @param leg Which it is, from 1
 * @param tier The tier of threat, or 0 for none
 * @returns The seconds
 */
export function legSeconds(far: number, top: number, leg: number, tier: number): number {
  const { first, last, threat, most } = RACE.pace;

  return far / (Math.min(top, most) * (first + ((last - first) * (leg - 1)) / (RACE.legs - 1) + threat * tier));
}

/**
 * Moves a race along.
 *
 * @param race The race
 * @param seconds The seconds passed
 * @param racers The seats of everyone in it still
 * @param first How long the first leg may take, in seconds
 * @returns How it stands then, and what happened, if anything did
 */
export function stepRace(race: TRace, seconds: number, racers: readonly number[], first: number): { readonly race: TRace; readonly event: TNullable<TRaceEvent> } {
  const { phase, home } = race;
  const timer = race.timer - seconds;

  if (phase === "over") {
    return { race, event: null };
  }

  if (phase === "ready") {
    return timer > 0 ? { race: { ...race, timer }, event: null } : { race: { ...race, phase: "on", timer: RACE.clock.start + first }, event: "off" };
  }

  if (timer <= 0 || (racers.length > 0 && racers.every(seat => home.includes(seat)))) {
    return { race: { ...race, phase: "over", timer: Math.max(0, timer) }, event: "over" };
  }

  return { race: { ...race, timer }, event: null };
}

/**
 * Has someone get through the next checkpoint. The first of them there puts the next leg's time on the clock, and the
 * first home leaves the others only so long.
 *
 * @param race The race
 * @param racer How they do
 * @param seat Their seat
 * @param next How long the next leg may take, in seconds
 * @returns How both stand then, and the seconds it put on the clock
 */
export function passGate(race: TRace, racer: TRacer, seat: number, next: number): { readonly race: TRace; readonly racer: TRacer; readonly gained: number } {
  const passed = racer.passed + 1;
  const ahead = passed > race.reached;
  const home = passed === RACE.legs;
  const gained = ahead && !home ? next : 0;
  const timer = race.timer + gained;

  return {
    race: {
      ...race,
      timer: ahead && home ? Math.min(timer, RACE.clock.others) : timer,
      reached: Math.max(race.reached, passed),
      home: home ? [...race.home, seat] : race.home,
    },
    racer: { ...racer, passed },
    gained,
  };
}

/**
 * Works out what getting through a checkpoint pays.
 *
 * @param race The race by then
 * @param passed How many that makes
 * @param seat Whoever did
 * @param others How many others are in it
 * @param left The seconds left on the clock as they did
 * @returns The points
 */
export function gatePay(race: TRace, passed: number, seat: number, others: number, left: number): number {
  const { gate, more, home, second, places } = RACE_POINTS;

  if (passed < RACE.legs) {
    return gate + more * (passed - 1);
  }

  return home + second * Math.floor(left) + (others > 0 ? places[race.home.indexOf(seat)] ?? 0 : 0);
}

/**
 * A racer as their place goes by them: who, how many checkpoints they got through, and how far along the way they are.
 */
export interface TRunning {
  readonly seat: number;
  readonly passed: number;
  readonly along: number;
}

/**
 * Orders a race's racers, the one ahead first: those home as they got there, then by how far they got.
 *
 * @param race The race
 * @param racers Them
 * @returns Their seats
 */
export function raceOrder(race: TRace, racers: readonly TRunning[]): number[] {
  const { home } = race;
  const rank = (seat: number): number => (home.includes(seat) ? home.indexOf(seat) : Infinity);

  return racers.toSorted((one, other) => {
    const [first, second] = [rank(one.seat), rank(other.seat)];

    return first === second ? other.passed - one.passed || other.along - one.along : first - second;
  }).map(({ seat }) => seat);
}

/**
 * Tells how a race that's over came out for someone in it.
 *
 * @param race The race
 * @param seat Their seat
 * @returns How
 */
export function raceOutcome(race: TRace, seat: number): TOutcome {
  return race.home.includes(seat) ? "finished" : "late";
}
