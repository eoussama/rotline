import type { TNullable } from "@eoussama/core";
import type { TEliteKind } from "../content/elites";
import type { TFeatureId } from "../content/features";
import type { TZombieKind, TZombieSpec } from "../content/zombies";
import type { TRandom } from "./random";
import type { TVec } from "./vec";

import { isDefined } from "@eoussama/core";

import { ZOMBIES } from "../content/zombies";
import { staysAway } from "./features";
import { pickBy, pickOne } from "./random";
import { dot, length, normalize } from "./vec";



/**
 * A round out of the ordinary: a pack of hounds, or a boss or the Butcher with a smaller wave.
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
 * The bosses, taking turns: the Hulk, the Matriarch, the Sawyer, and round again, starting with
 * whichever the run's cast says.
 */
const BOSSES: readonly TZombieKind[] = ["boss", "matriarch", "sawyer"];

/**
 * What a run is cast with: the round each kind first comes in, which boss comes first, and what whoever opened the room
 * left out.
 */
export interface TCast {
  readonly debuts: Readonly<Partial<Record<TZombieKind, number>>>;
  readonly firstBoss: number;
  readonly off: readonly TFeatureId[];
}

/**
 * The cast of a run that shuffles nothing: each kind comes as soon as it's fair.
 */
export const USUAL_CAST: TCast = { debuts: {}, firstBoss: 0, off: [] };

/**
 * The rounds a new kind of zombie turns up in, past the first few, and the kinds that take those
 * turns in an order of their own each run: those the player is warned of.
 */
const DEBUT_ROUNDS = [4, 6, 8, 9, 11, 12, 13, 14] as const;
const LATECOMERS = Object.values(ZOMBIES).filter(spec => spec.tip !== undefined && isDefined(spec.firstRound));

/**
 * How many times likelier a kind is in the round it first comes in, so its arrival is felt.
 */
const DEBUT_WEIGHT = 3;

/**
 * How often a regular zombie comes as an elite: none before this round, then more each round, up
 * to the most. Late rounds lean on elites, rather than ever tougher zombies, for their danger. A
 * round that calls for more has at least some, and more, up to a higher most.
 */
const ELITE_CHANCE = { from: 8, perRound: 0.016, most: 0.28, boosted: { least: 0.35, most: 0.6 } } as const;

/**
 * The elites, in the order a roll picks among them.
 */
const ELITE_KINDS: readonly TEliteKind[] = ["armored", "fast", "explosive", "splitting"];

/**
 * How far either side of straight ahead still counts as hitting a zombie from the front.
 */
const FRONT_HALF_ANGLE = Math.PI / 3;

/**
 * Tells whether a round is special. One whose boss is left out of the run is as it would be without.
 *
 * @param round The round number, from 1
 * @param cast The run's cast
 * @returns The kind of special round, or `null` for a regular one
 */
export function specialRound(round: number, cast: TCast = USUAL_CAST): TNullable<TSpecialRound> {
  const { off } = cast;

  if (round % BOSS_EVERY === 0 && !off.includes("bosses")) {
    return "boss";
  }

  if (round % BOSS_EVERY === BUTCHER_ROUND && !off.includes("butcher")) {
    return "butcher";
  }

  return round % HOUND_EVERY === 0 && !off.includes("hounds") ? "hounds" : null;
}

/**
 * Casts a run: shuffles the order new kinds of zombie turn up in, each never before it's fair, and
 * which boss comes first, so no two runs go the same way.
 *
 * @param random The random generator
 * @param off What's left out of the run
 * @returns The cast
 */
export function castRun(random: TRandom, off: TCast["off"] = []): TCast {
  const debuts: Partial<Record<TZombieKind, number>> = {};
  let waiting = LATECOMERS.filter(({ kind }) => !staysAway(off, kind));

  for (const round of DEBUT_ROUNDS) {
    const picked = pickOne(waiting.filter(spec => (spec.firstRound ?? Infinity) <= round), random);

    if (picked) {
      debuts[picked.kind] = round;
      waiting = waiting.filter(other => other !== picked);
    }
  }

  return { debuts, firstBoss: Math.floor(random() * BOSSES.length), off };
}

/**
 * Puts off the kind that would first come in a round, for a round that sends only kinds of its own.
 * It takes the next newcomer's round, that one the next, and so on, so each still gets a round to
 * itself; the last goes on to the next regular round.
 *
 * @param round The round number
 * @param cast The run's cast
 * @returns The cast, with nothing new coming in the round
 */
export function putOff(round: number, cast: TCast): TCast {
  if (!newcomer(round, cast)) {
    return cast;
  }

  const waiting = LATECOMERS
    .map(({ kind }) => ({ kind, debut: cast.debuts[kind] ?? 0 }))
    .filter(({ debut }) => debut >= round)
    .toSorted((a, b) => a.debut - b.debut);
  let after = (waiting.at(-1)?.debut ?? round) + 1;

  while (specialRound(after, cast) !== null) {
    after++;
  }

  return { ...cast, debuts: { ...cast.debuts, ...Object.fromEntries(waiting.map(({ kind }, index) => [kind, waiting[index + 1]?.debut ?? after])) } };
}

/**
 * Picks which boss a boss round brings: they take turns.
 *
 * @param round The round number, a boss round
 * @param cast The run's cast
 * @returns The boss's kind
 */
export function bossFor(round: number, cast: TCast = USUAL_CAST): TZombieKind {
  return BOSSES[(Math.max(1, Math.floor(round / BOSS_EVERY)) - 1 + cast.firstBoss) % BOSSES.length] ?? "boss";
}

/**
 * Picks a boss to send outside its own round: neither the one the last boss round brought nor the one
 * the next will, so none comes twice in a row.
 *
 * @param round The round being fought, or the last one fought
 * @param cast The run's cast
 * @returns The boss's kind
 */
export function bossBetween(round: number, cast: TCast = USUAL_CAST): TZombieKind {
  return bossFor((Math.floor(round / BOSS_EVERY) + 2) * BOSS_EVERY, cast);
}

/**
 * Gets the regular round a kind first comes in.
 *
 * @param spec The kind
 * @param cast The run's cast
 * @returns The round, or `null` for one that only comes in special rounds, or not at all
 */
function debutOf(spec: TZombieSpec, cast: TCast): TNullable<number> {
  return staysAway(cast.off, spec.kind) ? null : cast.debuts[spec.kind] ?? spec.firstRound;
}

/**
 * Checks whether a kind has turned up by a round.
 *
 * @param kind The kind
 * @param round The round number
 * @param cast The run's cast
 * @returns Whether it has, which one that only comes in special rounds never does
 */
export function hasDebuted(kind: TZombieKind, round: number, cast: TCast): boolean {
  return (debutOf(ZOMBIES[kind], cast) ?? Infinity) <= round;
}

/**
 * Finds the kind that first comes in a round, to warn the player of it.
 *
 * @param round The round number
 * @param cast The run's cast
 * @returns The kind, or `null` when nothing new comes, or it needs no warning
 */
export function newcomer(round: number, cast: TCast): TNullable<TZombieSpec> {
  return Object.values(ZOMBIES).find(spec => spec.tip !== undefined && debutOf(spec, cast) === round) ?? null;
}

/**
 * Rolls whether a regular zombie comes as an elite, and which: more often the later the round.
 *
 * @param round The round number
 * @param random The random generator
 * @param boost Multiplies the chance, such as for a round that calls for more elites, which has
 * some from its first round
 * @param cast The run's cast
 * @returns The elite, or `null` for a plain zombie
 */
export function rollElite(round: number, random: TRandom, boost = 1, cast: TCast = USUAL_CAST): TNullable<TEliteKind> {
  const { from, perRound, most, boosted } = ELITE_CHANCE;
  const usual = Math.max(0, (round - from + 1) * perRound);
  // A round that calls for more elites, such as under a blood moon, has them from its start.
  const chance = boost > 1 ? Math.min(boosted.most, Math.max(boosted.least, usual * boost)) : Math.min(most, usual);

  if (cast.off.includes("elites") || random() >= chance) {
    return null;
  }

  return ELITE_KINDS[Math.floor(random() * ELITE_KINDS.length)] ?? null;
}

/**
 * Lists the kinds a regular round can send: those introduced by then.
 *
 * @param round The round number
 * @param cast The run's cast
 * @returns The kinds
 */
export function kindsFor(round: number, cast: TCast = USUAL_CAST): TZombieSpec[] {
  return Object.values(ZOMBIES).filter((spec) => {
    const debut = debutOf(spec, cast);

    return isDefined(debut) && debut <= round && spec.weight > 0;
  });
}

/**
 * Picks the kind of the next zombie in a round, weighted among the kinds it allows. Hound rounds
 * send only hounds.
 *
 * @param round The round number
 * @param random The random generator
 * @param cast The run's cast
 * @returns The kind
 */
export function pickKind(round: number, random: TRandom, cast: TCast = USUAL_CAST): TZombieKind {
  if (specialRound(round, cast) === "hounds") {
    return "hound";
  }

  const kinds = kindsFor(round, cast);
  const fresh = newcomer(round, cast);

  return pickBy(kinds, spec => spec.weight * (spec === fresh ? DEBUT_WEIGHT : 1), random)?.kind ?? "walker";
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
