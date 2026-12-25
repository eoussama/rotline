import type { TNullable } from "@eoussama/core";
import type { TCarBody } from "../content/vehicles";
import type { TCarBuild, TCarPose, TMotion } from "./driving";
import type { TVec } from "./vec";

import { onCar } from "./driving";
import { length } from "./vec";



/**
 * The places in a car: the driver's first, then those that ride along on it. Each has the seat of whoever is in it,
 * or `null`.
 */
export type TPlaces = readonly TNullable<number>[];

/**
 * Slower than this over the ground, in world units a second, and turning slower than this, in radians a second, a car
 * no one drives has come to rest.
 */
const RESTS = { speed: 14, spin: 0.2 } as const;

/**
 * How far from a car's sides whoever gets out of it stands, over the ground in world units: close by, or where there's
 * no room there, farther off.
 */
const OUT = [24, 50] as const;

/**
 * How far from a car's sides its very edge is, just clear of the ground it takes up, whose slices stick out a little
 * past the sides of a car that's turned.
 */
const EDGE = 6;

/**
 * Where round a car to get out, best first, as shares of half its length and width: the driver's door, the one across
 * from it, then behind each of those, and off its tail and its nose.
 */
const DOORS: readonly TVec[] = [{ x: 0.15, y: -1 }, { x: 0.15, y: 1 }, { x: -0.55, y: -1 }, { x: -0.55, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }];

/**
 * Readies a car's places, all of them free.
 *
 * @param body Its body
 * @returns The places
 */
export function placesOf(body: TCarBody): TPlaces {
  return [null, ...body.deck.map(() => null)];
}

/**
 * Puts someone in a car: at the wheel while no one is and they may drive it, or else on it, behind whoever drives.
 *
 * @param places Its places
 * @param seat Their seat
 * @param drives Whether they may drive it
 * @returns The places with them in one, or `null` when there's none for them
 */
export function takePlace(places: TPlaces, seat: number, drives: boolean): TNullable<TPlaces> {
  const free = places.findIndex((taken, place) => taken === null && (place > 0 ? places[0] !== null : drives));

  return free === -1 || places.includes(seat) ? null : places.map((taken, place) => (place === free ? seat : taken));
}

/**
 * Takes someone out of a car.
 *
 * @param places Its places
 * @param seat Their seat
 * @returns The places without them
 */
export function leavePlace(places: TPlaces, seat: number): TPlaces {
  return places.map(taken => (taken === seat ? null : taken));
}

/**
 * Tells whether a car no one drives has come to rest.
 *
 * @param motion How it moves
 * @returns Whether it has
 */
export function hasStopped(motion: TMotion): boolean {
  return length(motion.velocity) < RESTS.speed && Math.abs(motion.spin) < RESTS.spin;
}

/**
 * Lists where to get out of a car, best first: by its doors, then farther off, each with the spot on the car's edge
 * that it's reached from.
 *
 * @param pose How it stands
 * @param size How long and wide it is
 * @returns The spots, in the world
 */
export function waysOut(pose: TCarPose, size: TCarBuild["size"]): { readonly from: TVec; readonly to: TVec }[] {
  const [long, wide] = [size.length / 2, size.width / 2];
  const spot = ({ x, y }: TVec, far: number): TVec => onCar(pose, { x: x * long + (Math.abs(x) === 1 ? Math.sign(x) * far : 0), y: y * wide + Math.sign(y) * far });

  return OUT.flatMap(far => DOORS.map(door => ({ from: spot(door, EDGE), to: spot(door, far) })));
}
