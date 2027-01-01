import type { TNullable } from "@eoussama/core";
import type { TAbilityEffect } from "../content/abilities";

import { RIVAL_HARM } from "../content/versus";
import { guardFor, reelsFor } from "./versus";



/**
 * A survivor's ability since it was let go: how long it lasts and still does, and how long ago that was, in seconds.
 */
export interface TSpecial {
  /** Whether it's about what it did to the horde, which slows down with the world, rather than about the survivor */
  readonly outward: boolean;
  readonly lasts: number;
  readonly left: number;
  readonly age: number;
}

/**
 * How long an ability's name stays up after it's let go, in seconds, however soon it's over.
 */
export const SPECIAL_TITLE = 1.9;

/**
 * How long before that its name starts on its way out.
 */
export const SPECIAL_LEAVES = 0.22;

/**
 * How long an ability has to last for its time to be worth counting down, in seconds: one that's over before its name is
 * says all there is to say with that.
 */
export const SPECIAL_TIMED = 2;

/**
 * The share of its time from which on an ability is running out, which all that counts it down shows alike.
 */
export const SPECIAL_LAST = 0.25;

/**
 * Works out how long an ability lasts: what it does for the survivor, or to those around them, until the last of it.
 *
 * @param effect What it does
 * @param match Whether it's in a match, where those shooting at each other are held, burn and are kept from harm for less
 * @returns How long, in seconds
 */
export function lastsFor(effect: TAbilityEffect, match: boolean): number {
  switch (effect.kind) {
    case "supply":

    case "slow":

    case "rampage":
      return effect.seconds;

    case "ring":
      return effect.rings * effect.gap;

    case "heal":
      return guardFor(effect.guard, match);

    case "fire":
      return match ? RIVAL_HARM.burn.seconds : effect.burn.seconds;

    case "shells":
      return effect.count * effect.gap;

    case "stun":
      return match ? reelsFor(effect.seconds) : effect.seconds;
  }
}

/**
 * Starts the clock on an ability someone let go.
 *
 * @param effect What it does
 * @param match Whether it's in a match
 * @returns It, just let go
 */
export function startSpecial(effect: TAbilityEffect, match: boolean): TSpecial {
  const lasts = lastsFor(effect, match);

  return { outward: effect.kind === "fire" || effect.kind === "stun", lasts, left: lasts, age: 0 };
}

/**
 * Lets time go by for an ability.
 *
 * @param special The ability, if there's one
 * @param own The seconds that went by for the players
 * @param seconds The seconds that went by for the world
 * @returns It, or `null` once it's over and its name has had its time
 */
export function fadeSpecial(special: TNullable<TSpecial>, own: number, seconds: number): TNullable<TSpecial> {
  if (!special) {
    return null;
  }

  const left = Math.max(0, special.left - (special.outward ? seconds : own));
  const age = special.age + own;

  return left > 0 || age < SPECIAL_TITLE ? { ...special, left, age } : null;
}
