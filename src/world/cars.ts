import type { TNullable } from "@eoussama/core";
import type { TVehicleId } from "../content/vehicles";

import { VEHICLE_IDS } from "../content/vehicles";



/**
 * Which way something lies: down the screen, or across it.
 */
export type TLie = "down" | "across";

/**
 * A car left in town.
 */
export interface TCar {
  readonly make: TVehicleId;
  /** What it's called among the baked models, however it lies */
  readonly model: string;
  /** Whether it's armored, which no fire about town has got to yet */
  readonly armored: boolean;
  readonly prop: string;
  /** The way it points as it's drawn, over the ground, in radians */
  readonly faces: number;
  /** How it looks burned out, or `null` for its own picture charred */
  readonly burnt: TNullable<string>;
}

/**
 * A car parked along a street or in a lot, square to it.
 */
export interface TParkedCar extends TCar {
  readonly burnt: string;
  readonly lies: TLie;
}

/**
 * The views each make is drawn from, by the way it lies.
 */
const VIEWS: Readonly<Record<TLie, number>> = { down: 0, across: 1 };

/**
 * The way a car points as it's parked in town, over the ground, by the way it lies.
 */
const PARKED: Readonly<Record<TLie, number>> = { down: Math.PI / 2, across: Math.PI };

/**
 * How many ways a car that's driven is drawn pointing: enough that turning a picture the little there is between two
 * of them, for it to point exactly where it goes, never shows.
 */
export const CAR_HEADINGS = 32;

/**
 * The other ways cars are left in town, among those they're drawn pointing as they're driven: to the right and up the
 * screen, and aslant with their nose down or up it.
 */
export const LEFT_FACING = [0, 24, 3, 13, 20, 28] as const;

/**
 * Lists every make lying one way.
 *
 * @param lies Which way
 * @param armored Whether they're armored
 * @returns The cars
 */
function makesOf(lies: TLie, armored = false): readonly TParkedCar[] {
  return VEHICLE_IDS.map((make) => {
    const model = `car-${make}${armored ? "-armored" : ""}`;

    return { make, model, armored, prop: `${model}-${VIEWS[lies]}`, faces: PARKED[lies], burnt: `${model}-burnt-${VIEWS[lies]}`, lies };
  });
}

/**
 * Cars parked or left around town, by the way they lie, and the armored ones a district at war leaves.
 */
export const CARS: Readonly<Record<TLie, readonly TParkedCar[]>> = { down: makesOf("down"), across: makesOf("across") };
export const ARMORED: Readonly<Record<TLie, readonly TParkedCar[]>> = { down: makesOf("down", true), across: makesOf("across", true) };

/**
 * Every car parked square to a street or a lot.
 */
const SQUARE = [CARS, ARMORED].flatMap(({ down, across }) => [...down, ...across]);

/**
 * Every other way each model is left in town, by the model.
 */
export const OTHERWISE: ReadonlyMap<string, readonly TCar[]> = new Map(SQUARE.map(({ make, model, armored }) => [model, LEFT_FACING.map(view => ({
  make,
  model,
  armored,
  prop: `${model}-at-${view}`,
  faces: (view / CAR_HEADINGS) * Math.PI * 2,
  burnt: null,
}))]));

/**
 * Lists every way a model of car is left in town.
 *
 * @param model The model
 * @returns It, each way
 */
export function waysOf(model: string): readonly TCar[] {
  return [...SQUARE.filter(car => car.model === model), ...OTHERWISE.get(model) ?? []];
}

/**
 * Finds a parked car pointing the other way.
 *
 * @param car The car
 * @returns It, turned right round, or `null` when it isn't drawn so
 */
export function turnedAbout(car: TCar): TNullable<TCar> {
  return OTHERWISE.get(car.model)?.find(({ faces }) => Math.cos(faces - car.faces) < -0.999) ?? null;
}

/**
 * Every car that isn't a wreck yet, by the prop it's drawn with.
 */
export const CAR_PROPS: ReadonlyMap<string, TCar> = new Map([...SQUARE, ...[...OTHERWISE.values()].flat()].map(car => [car.prop, car]));
