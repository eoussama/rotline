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
