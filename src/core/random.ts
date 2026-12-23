import type { TNullable } from "@eoussama/core";
import { isDefined } from "@eoussama/core";



/**
 * Returns a number from 0 up to 1, like `Math.random`.
 */
export type TRandom = () => number;

/**
 * Creates a seeded random generator (mulberry32): the same seed always gives the same numbers,
 * so rolls can be tested and replayed.
 *
 * @param seed Any integer
 * @returns The generator
 */
export function seededRandom(seed: number): TRandom {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6D2B79F5) >>> 0;

    let mixed = state;

    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Picks one item at random.
 *
 * @param items The items to pick from
 * @param random The random generator
 * @returns The item, or `null` when there are none
 */
export function pickOne<T>(items: readonly T[], random: TRandom): TNullable<T> {
  return items[Math.floor(random() * items.length)] ?? null;
}

/**
 * Picks distinct items at random.
 *
 * @param items The items to pick from
 * @param count How many to pick; fewer come back when there aren't enough items
 * @param random The random generator
 * @returns The picked items, in random order
 */
export function pickDistinct<T>(items: readonly T[], count: number, random: TRandom): T[] {
  const pool = [...items];
  const picked: T[] = [];

  while (picked.length < count && pool.length > 0) {
    const [item] = pool.splice(Math.floor(random() * pool.length), 1);

    if (isDefined(item)) {
      picked.push(item);
    }
  }

  return picked;
}

/**
 * Picks an index at random, each as likely as its weight against the others. Weights of nothing
 * or less are never picked.
 *
 * @param weights Each item's weight
 * @param random The random generator
 * @returns The picked index, or `null` when no weight is above nothing
 */
export function pickWeighted(weights: readonly number[], random: TRandom): TNullable<number> {
  const total = weights.reduce((sum, weight) => sum + Math.max(weight, 0), 0);
  let roll = random() * total;
  let last: TNullable<number> = null;

  for (const [index, weight] of weights.entries()) {
    if (weight > 0) {
      last = index;
      roll -= weight;

      if (roll < 0) {
        return index;
      }
    }
  }

  // Rounding can leave a sliver of the roll past the end, which belongs to the last weight.
  return last;
}

/**
 * Picks one of many at random, each as likely as its weight next to the others'.
 *
 * @param items What to pick from
 * @param weightOf Finds how likely each is
 * @param random The random generator
 * @returns The one picked, or `null` with none to pick
 */
export function pickBy<T>(items: readonly T[], weightOf: (item: T) => number, random: TRandom): TNullable<T> {
  const picked = pickWeighted(items.map(weightOf), random);

  return picked === null ? null : items[picked] ?? null;
}

/**
 * Shuffles a list with the given dice.
 *
 * @param items The list
 * @param random The dice
 * @returns A shuffled copy
 */
export function shuffled<T>(items: readonly T[], random: TRandom): T[] {
  const copy = [...items];

  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    const held = copy[index] as T;

    copy[index] = copy[other] as T;
    copy[other] = held;
  }

  return copy;
}
