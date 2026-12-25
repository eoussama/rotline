import type { TNullable } from "@eoussama/core";
import type { TRandom } from "./random";

import { t } from "./words";



/**
 * What a car can be short of, and what someone can bring it.
 */
export type TCarPart = "engine" | "tire" | "fuel";

/**
 * What someone brings a car: which part, and how many of them, such as a pair of tires.
 */
export interface TCarSupply {
  readonly part: TCarPart;
  readonly count: number;
}

/**
 * What's fitted to a car of all it takes to go: how many of its tires are gone, and whether its engine is in there.
 */
export interface TCarFit {
  readonly flats: number;
  readonly engine: boolean;
}

/**
 * What a car has of all it takes to go: what's fitted to it, and how full its tank is, from 0 to 1.
 */
export interface TCarWorks extends TCarFit {
  readonly fuel: number;
}

/**
 * What a car that has it all has.
 */
export const WHOLE_WORKS: TCarWorks = { flats: 0, engine: true, fuel: 1 };

/**
 * How much of a tank a can fills.
 */
export const CAN = 0.45;

/**
 * How full a tank is, at least, for no more to go in.
 */
const FULL = 0.98;

/**
 * How cars are left about town, for each hundred: ready to go, out of gas, with tires gone, both, or with even the
 * engine gone. Few are ready, so that most take some finding of parts first.
 */
const LEFT = { ready: 16, dry: 28, flat: 24, stuck: 16, gutted: 16 } as const;

/**
 * How full the tank of a car is that has any gas left, at least and at most, and how many of those with tires gone have
 * lost two of them.
 */
const TANK = { least: 0.3, most: 0.75 } as const;
const TWO_FLAT = 0.3;

/**
 * Rolls what a car left about town still has. It takes as many rolls whatever comes of them.
 *
 * @param random The dice
 * @returns What it has
 */
export function rollWorks(random: TRandom): TCarWorks {
  const roll = random() * 100;
  const fuel = TANK.least + random() * (TANK.most - TANK.least);
  const flats = random() < TWO_FLAT ? 2 : 1;
  const { ready, dry, flat, stuck } = LEFT;

  if (roll < ready) {
    return { flats: 0, engine: true, fuel };
  }

  if (roll < ready + dry) {
    return { flats: 0, engine: true, fuel: 0 };
  }

  if (roll < ready + dry + flat) {
    return { flats, engine: true, fuel };
  }

  return roll < ready + dry + flat + stuck ? { flats, engine: true, fuel: 0 } : { flats: 0, engine: false, fuel };
}

/**
 * Says what keeps a car from going.
 *
 * @param works What it has
 * @returns It, in words, or `null` when nothing does
 */
export function lackText(works: TCarWorks): TNullable<string> {
  const { flats, engine, fuel } = works;

  if (!engine) {
    return t("Needs an engine");
  }

  if (flats > 0 && fuel === 0) {
    return flats > 1 ? t("Needs two tires and gas") : t("Needs a tire and gas");
  }

  if (flats > 0) {
    return flats > 1 ? t("Needs two tires") : t("Needs a tire");
  }

  return fuel > 0 ? null : t("Needs gas");
}

/**
 * Says what bringing a car something would do.
 *
 * @param supply What's brought
 * @returns It, in words
 */
export function supplyText(supply: TCarSupply): string {
  switch (supply.part) {
    case "engine":
      return t("Fit the engine");

    case "tire":
      return supply.count > 1 ? t("Fit the tires") : t("Fit the tire");

    case "fuel":
      return t("Fill the tank");
  }
}

/**
 * Checks whether a tank has room for more gas.
 *
 * @param fuel How full it is, from 0 to 1
 * @returns Whether it does
 */
export function hasRoom(fuel: number): boolean {
  return fuel < FULL;
}

/**
 * Puts something into a car.
 *
 * @param works What it has
 * @param supply What's put in
 * @returns What it has then, or `null` with no room for it
 */
export function fitted(works: TCarWorks, supply: TCarSupply): TNullable<TCarWorks> {
  const { part, count } = supply;

  switch (part) {
    case "engine":
      return works.engine ? null : { ...works, engine: true };

    case "tire":
      return works.flats > 0 ? { ...works, flats: Math.max(0, works.flats - count) } : null;

    case "fuel":
      return hasRoom(works.fuel) ? { ...works, fuel: Math.min(1, works.fuel + CAN * count) } : null;
  }
}
