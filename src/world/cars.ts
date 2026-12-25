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
  /** How it looks burned out */
  readonly burnt: string;
  readonly lies: TLie;
}

/**
 * The views each make is drawn from, by the way it lies.
 */
const VIEWS: Readonly<Record<TLie, number>> = { down: 0, across: 1 };

/**
 * The way a car points as it's left in town, over the ground, by the way it lies.
 */
export const HEADINGS: Readonly<Record<TLie, number>> = { down: Math.PI / 2, across: Math.PI };

/**
 * Lists every make lying one way.
 *
 * @param lies Which way
 * @param armored Whether they're armored
 * @returns The cars
 */
function makesOf(lies: TLie, armored = false): readonly TCar[] {
  return VEHICLE_IDS.map((make) => {
    const model = `car-${make}${armored ? "-armored" : ""}`;

    return { make, model, armored, prop: `${model}-${VIEWS[lies]}`, burnt: `${model}-burnt-${VIEWS[lies]}`, lies };
  });
}

/**
 * Cars parked or left around town, by the way they lie, and the armored ones a district at war leaves.
 */
export const CARS: Readonly<Record<TLie, readonly TCar[]>> = { down: makesOf("down"), across: makesOf("across") };
export const ARMORED: Readonly<Record<TLie, readonly TCar[]>> = { down: makesOf("down", true), across: makesOf("across", true) };

/**
 * Every car that isn't a wreck yet, by the prop it's drawn with.
 */
export const CAR_PROPS: ReadonlyMap<string, TCar> = new Map([CARS, ARMORED].flatMap(({ down, across }) => [...down, ...across]).map(car => [car.prop, car]));
