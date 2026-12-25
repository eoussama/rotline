import type { TCarSpot } from "./vehicles";

import rows from "../../assets/baked/car-spots.json";



/**
 * The sides of a car, its top among them, as whoever sits at its wheel has them.
 */
export const CAR_FACES = ["top", "right", "left", "front", "back"] as const;

/**
 * A side of a car.
 */
export type TCarFace = typeof CAR_FACES[number];

/**
 * A spot on a car's outside that a mark can go on, in world units, and how far one there may reach from its middle.
 */
export interface TMarkSpot extends TCarSpot {
  readonly face: TCarFace;
  readonly room: number;
}

/**
 * A spot as the sprite baker saves it: which side it's on, where, and how much room there is.
 */
export type TSpotRow = [face: number, x: number, y: number, up: number, room: number];

/**
 * The spots on each model of car that marks go on, by the model's name: found on the models themselves by the sprite
 * baker, so that none is ever beside the car, on a wheel, or drawn over a part that stands before it.
 */
export const CAR_SPOTS: ReadonlyMap<string, readonly TMarkSpot[]> = new Map(Object.entries(rows as unknown as Readonly<Record<string, readonly TSpotRow[]>>)
  .map(([model, spots]) => [model, spots.map(([face, x, y, up, room]) => ({ face: CAR_FACES[face]!, x, y, up, room }))]));
