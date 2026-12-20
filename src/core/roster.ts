import type { TNullable } from "@eoussama/core";
import type { TEliteKind } from "../content/elites";
import type { TZombieKind, TZombieSpec } from "../content/zombies";
import type { TRandom } from "./random";
import type { TVec } from "./vec";

import { isDefined } from "@eoussama/core";

import { ZOMBIES } from "../content/zombies";
import { dot, length, normalize } from "./vec";



/**
 * A round out of the ordinary: a pack of hounds, a boss with a smaller wave, or the Butcher with a
 * full one.
 */
export type TSpecialRound = "hounds" | "boss" | "butcher";

/**
 * How often the special rounds come: hounds every 5th round, a boss every 10th instead, and the
 * Butcher on the 7th of every ten.
 */
const HOUND_EVERY = 5;
const BOSS_EVERY = 10;
const BUTCHER_ROUND = 7;

/**
 * The bosses, taking turns: the Hulk on the 10th round, the Matriarch on the 20th, and so on.
 */
const BOSSES: readonly TZombieKind[] = ["boss", "matriarch"];

/**
 * How often a regular zombie comes as an elite: none before this round, then more each round, up
 * to the most. Late rounds lean on elites, rather than ever tougher zombies, for their danger. A
 * round that calls for more has at least some, and more, up to a higher most.
 */
const ELITE_CHANCE = { from: 6, perRound: 0.014, most: 0.28, boosted: { least: 0.35, most: 0.6 } } as const;

/**
 * The elites, in the order a roll picks among them.
 */
const ELITE_KINDS: readonly TEliteKind[] = ["armored", "fast", "explosive", "splitting"];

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

  if (round % BOSS_EVERY === BUTCHER_ROUND) {
    return "butcher";
  }

  return round % HOUND_EVERY === 0 ? "hounds" : null;
}

/**
 * Picks which boss a boss round brings: they take turns.
 *
 * @param round The round number, a boss round
 * @returns The boss's kind
 */
export function bossFor(round: number): TZombieKind {
  return BOSSES[(Math.max(1, Math.floor(round / BOSS_EVERY)) - 1) % BOSSES.length] ?? "boss";
}

/**
 * Rolls whether a regular zombie comes as an elite, and which: more often the later the round.
 *
 * @param round The round number
 * @param random The random generator
 * @param boost Multiplies the chance, such as for a round that calls for more elites, which has
 * some from its first round
 * @returns The elite, or `null` for a plain zombie
 */
export function rollElite(round: number, random: TRandom, boost = 1): TNullable<TEliteKind> {
  const { from, perRound, most, boosted } = ELITE_CHANCE;
  const usual = Math.max(0, (round - from + 1) * perRound);
  // A round that calls for more elites, such as under a blood moon, has them from its start.
  const chance = boost > 1 ? Math.min(boosted.most, Math.max(boosted.least, usual * boost)) : Math.min(most, usual);

  if (random() >= chance) {
    return null;
  }

  return ELITE_KINDS[Math.floor(random() * ELITE_KINDS.length)] ?? null;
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
