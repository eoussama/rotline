import type { TNullable } from "@eoussama/core";
import type { TZombieKind, TZombieSpec } from "../content/zombies";
import type { TRandom } from "./random";
import type { TVec } from "./vec";

import { isDefined } from "@eoussama/core";

import { ZOMBIES } from "../content/zombies";
import { dot, length, normalize } from "./vec";



/**
 * A round out of the ordinary: a pack of hounds, or a boss with a smaller wave.
 */
export type TSpecialRound = "hounds" | "boss";

/**
 * How often the special rounds come: hounds every 5th round, the boss every 10th instead.
 */
const HOUND_EVERY = 5;
const BOSS_EVERY = 10;

/**
 * How far either side of straight ahead still counts as hitting a zombie from the front.
 */
const FRONT_HALF_ANGLE = Math.PI / 3;

/**
 * Tells whether a round is special.
 *
 * @param round The round number, from 1
 * @returns The kind of special round, or `null` for a regular one
 */
export function specialRound(round: number): TNullable<TSpecialRound> {
  if (round % BOSS_EVERY === 0) {
    return "boss";
  }

  return round % HOUND_EVERY === 0 ? "hounds" : null;
}

/**
 * Lists the kinds a regular round can send: those introduced by then.
 *
 * @param round The round number
 * @returns The kinds
 */
export function kindsFor(round: number): TZombieSpec[] {
  return Object.values(ZOMBIES).filter(spec => isDefined(spec.firstRound) && spec.firstRound <= round && spec.weight > 0);
}

/**
 * Picks the kind of the next zombie in a round, weighted among the kinds it allows. Hound rounds
 * send only hounds.
 *
 * @param round The round number
 * @param random The random generator
 * @returns The kind
 */
export function pickKind(round: number, random: TRandom): TZombieKind {
  if (specialRound(round) === "hounds") {
    return "hound";
  }

  const kinds = kindsFor(round);
  let roll = random() * kinds.reduce((total, spec) => total + spec.weight, 0);

  for (const spec of kinds) {
    roll -= spec.weight;

    if (roll < 0) {
      return spec.kind;
    }
  }

  return "walker";
}

/**
 * Gets a zombie's health for its kind, from the round's base health.
 *
 * @param kind The kind
 * @param roundHealth The round's zombie health, in pistol hits
 * @returns The health, at least one hit
 */
export function kindHealth(kind: TZombieKind, roundHealth: number): number {
  return Math.max(1, Math.round(roundHealth * ZOMBIES[kind].health));
}

/**
 * Gets the damage a hit does to a zombie, which its front armor softens when the hit comes at
 * its face.
 *
 * @param kind The zombie's kind
 * @param facing The way it faces
 * @param travel The way the hit travels, such as a bullet's direction
 * @param amount The hit's damage
 * @returns The damage dealt
 */
export function armoredDamage(kind: TZombieKind, facing: TVec, travel: TVec, amount: number): number {
  const armor = ZOMBIES[kind].frontArmor;

  if (armor === 1 || length(facing) === 0 || length(travel) === 0) {
    return amount;
  }

  // A hit traveling against the way it faces lands on its front.
  const head = dot(normalize(facing), normalize(travel));

  return head <= -Math.cos(FRONT_HALF_ANGLE) ? amount * armor : amount;
}
