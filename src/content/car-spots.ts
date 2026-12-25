import type { TMarkSpot, TSpotRow } from "../core/car-marks";

import rows from "../../assets/baked/mark-spots.json";
import { CAR_FACES } from "../core/car-marks";



/**
 * The spots on each model of car that marks go on, by the model's name: found on the models themselves by the sprite
 * baker, so that none is ever beside the car, on a wheel, or drawn over a part that stands before it.
 */
export const CAR_SPOTS: ReadonlyMap<string, readonly TMarkSpot[]> = new Map(Object.entries(rows as unknown as Readonly<Record<string, readonly TSpotRow[]>>)
  .map(([model, spots]) => [model, spots.map(([face, x, y, up, room]) => ({ face: CAR_FACES[face]!, x, y, up, room }))]));
