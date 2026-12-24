import type { TRandom } from "./random";

import { CODE_LETTERS, spellCode } from "./code";
import { seededRandom } from "./random";



/**
 * A run's seed: what the player typed or was shown, and the number every roll grows from. The same
 * seed always builds the same town and rolls the same dice.
 */
export interface TSeed {
  readonly text: string;
  readonly value: number;
}

/**
 * How long a random seed is.
 */
const RANDOM_SEED_LENGTH = 6;

/**
 * The longest seed the player can type, in characters.
 */
export const TYPED_SEED_LENGTH = 24;

/**
 * Mixes a number's bits thoroughly, so nearby inputs give unrelated outputs (murmur3's finish).
 *
 * @param value Any integer
 * @returns The mixed 32-bit value
 */
function scramble(value: number): number {
  let mixed = value >>> 0;

  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x85EBCA6B);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xC2B2AE35);

  return (mixed ^ (mixed >>> 16)) >>> 0;
}

/**
 * Combines a seed with other numbers, such as a crossing's coordinates, into a seed of its own:
 * the same inputs always give the same result.
 *
 * @param seed The seed
 * @param parts The other numbers
 * @returns The combined seed
 */
export function mixSeed(seed: number, ...parts: readonly number[]): number {
  return parts.reduce<number>((mixed, part) => scramble(mixed ^ scramble(Math.trunc(part) + 0x9E3779B9)), scramble(seed));
}

/**
 * Makes dice for one thing in a seeded run, such as one crossing of the town.
 *
 * @param seed The run's seed
 * @param parts What the dice are for, such as a crossing's coordinates
 * @returns The dice
 */
export function diceFor(seed: number, ...parts: readonly number[]): TRandom {
  return seededRandom(mixSeed(seed, ...parts));
}

/**
 * Reads a seed from text: digits are the number itself, anything else is hashed, letter case aside.
 *
 * @param text The text, such as what the player typed
 * @returns The seed, or `null` for blank text
 */
export function seedOf(text: string): TSeed | null {
  const trimmed = text.trim();

  if (trimmed === "") {
    return null;
  }

  if (/^\d{1,9}$/.test(trimmed)) {
    return { text: trimmed, value: Number(trimmed) };
  }

  // FNV-1a over the characters, then scrambled.
  let hash = 0x811C9DC5;

  for (const character of trimmed.toUpperCase()) {
    hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 0x01000193);
  }

  return { text: trimmed, value: scramble(hash) };
}

/**
 * Rolls a random seed, spelled as a short code that's easy to read out and type back in.
 *
 * @param random The dice
 * @returns The seed
 */
export function randomSeed(random: TRandom = Math.random): TSeed {
  const text = spellCode(RANDOM_SEED_LENGTH, random);

  return seedOf(text) ?? { text, value: 0 };
}

/**
 * Checks whether a seed looks like one the game rolled by itself, rather than one somebody typed.
 *
 * @param text The seed's text
 * @returns Whether it does
 */
export function isRolled(text: string): boolean {
  return text.length === RANDOM_SEED_LENGTH && [...text].every(letter => CODE_LETTERS.includes(letter));
}
