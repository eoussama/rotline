import type { TGiving, TObstacles, TRoad } from "../core/driving";
import type { TBox } from "../core/vec";
import type { Level } from "./level";

import { boxesOverlap } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * What a car drives over and into about town, but for the other cars, which move: how well the ground holds, and what's
 * in the way in some ground, with the cars there, itself too, left out by their map objects.
 */
export interface TStreet extends Pick<TRoad, "hold"> {
  readonly around: (area: TBox, cars: readonly number[]) => Pick<TObstacles, "blocks" | "gives">;
}

/**
 * Tells what a car drives over and into about town. What gives when it's run into isn't among what stops it, and
 * nothing the level walls off ever gives: no wall, window, shut door, bigger prop but for a car, or anything the player
 * built.
 *
 * @param level The level
 * @param fixtures Other ground that stops it, such as stands
 * @param wet Whether it rains
 * @param gives Lists what gives in some ground
 * @returns The street
 */
export function streetOf(level: Pick<Level, "roadblocks">, fixtures: readonly TBox[], wet: boolean, gives: (area: TBox) => readonly TGiving[]): TStreet {
  return {
    hold: wet ? SETTINGS.cars.wetHold : 1,
    around: (area, cars) => {
      const giving = gives(area);
      const loose = new Set(giving.map(({ box }) => box));

      return { gives: giving, blocks: [...level.roadblocks(area, cars).filter(box => !loose.has(box)), ...fixtures.filter(box => boxesOverlap(box, area))] };
    },
  };
}
