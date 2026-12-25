import type { TGiving, TRoad } from "../core/driving";
import type { TBox } from "../core/vec";
import type { Level } from "./level";

import { boxesOverlap } from "../core/vec";
import { SETTINGS } from "../settings";



/**
 * Tells what a car drives over and into about town. What gives when it's run into isn't among what stops it, and
 * nothing the level walls off ever gives: no wall, window, shut door, bigger prop, or anything the player built.
 *
 * @param car The car's map object, which isn't in its own way
 * @param level The level
 * @param fixtures Other ground that stops it, such as stands
 * @param wet Whether it rains
 * @param gives Lists what gives in some ground
 * @returns The road
 */
export function roadFor(car: number, level: Pick<Level, "roadblocks">, fixtures: readonly TBox[], wet: boolean, gives: (area: TBox) => readonly TGiving[]): TRoad {
  return {
    hold: wet ? SETTINGS.cars.wetHold : 1,
    around: (area) => {
      const giving = gives(area);
      const loose = new Set(giving.map(({ box }) => box));

      return { gives: giving, blocks: [...level.roadblocks(area, car).filter(box => !loose.has(box)), ...fixtures.filter(box => boxesOverlap(box, area))] };
    },
  };
}
