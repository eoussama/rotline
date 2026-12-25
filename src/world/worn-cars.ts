import type { TFragment } from "../core/fragment";
import type { TRandom } from "../core/random";

import { rollWorks } from "../core/car-parts";
import { diceFor } from "../core/seed";
import { CAR_PROPS } from "./cars";
import { byWeight } from "./districts";



/**
 * Sets the dice for what cars have been through, and for what they still have of all it takes to go, apart from the
 * rest of the town's.
 */
const WORN_SALT = 18;
const WORKS_SALT = 19;

/**
 * What a car has left when it isn't whole, as a share of its health, at least and at most: dented, battered, or so far
 * gone that it smokes. Never so little that it's on fire, or it would blow up before anyone gets there.
 */
const LEFT = { dented: [0.7, 0.95], battered: [0.63, 0.66], smoking: [0.33, 0.6] } as const;

/**
 * How many of the cars about town are in each state, for each hundred.
 */
const STATES = { burnt: 12, smoking: 7, battered: 16, dented: 27, whole: 38 } as const;

/**
 * How many of those that ran into something burned out.
 */
const BURNT_CRASHES = 0.3;

/**
 * Picks a share between two.
 *
 * @param between The least and the most
 * @param random The dice
 * @returns The share
 */
function shareOf(between: readonly [number, number], random: TRandom): number {
  return between[0] + random() * (between[1] - between[0]);
}

/**
 * Rolls what's left of a car that ran into something.
 *
 * @param random The dice
 * @returns Its health, as a share of what it has when whole, 0 for one that burned out
 */
export function wornByCrash(random: TRandom): number {
  return random() < BURNT_CRASHES ? 0 : shareOf(LEFT.smoking, random);
}

/**
 * Rolls what a car left about town has been through.
 *
 * @param random The dice
 * @returns Its health, as a share of what it has when whole, 0 for one that burned out
 */
function wornBy(random: TRandom): number {
  const state = byWeight(STATES, random());

  return state === "burnt" ? 0 : state === "whole" ? 1 : shareOf(LEFT[state], random);
}

/**
 * Has the cars in a piece of town look as if they've been through something, each its own way: whole, dented, battered,
 * smoking, or burned out long ago. Most are out of gas, too, or have tires or even the engine gone.
 *
 * @param fragment The piece of town
 * @param seed The town's seed
 * @returns It, with its cars worn
 */
export function wearCars(fragment: TFragment, seed: number): TFragment {
  if (!fragment.props.some(({ name }) => CAR_PROPS.has(name))) {
    return fragment;
  }

  const props = fragment.props.map((placement) => {
    const { name, image, worn } = placement;

    if (!CAR_PROPS.has(name)) {
      return placement;
    }

    const dice = (salt: number): TRandom => diceFor(seed, salt, Math.floor(image.left), Math.floor(image.bottom));

    return { ...placement, worn: worn ?? wornBy(dice(WORN_SALT)), works: rollWorks(dice(WORKS_SALT)) };
  });

  return { ...fragment, props };
}
