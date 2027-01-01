import type { TNullable } from "@eoussama/core";
import type { TMoveSet } from "../core/powers";
import type { TBlast } from "./weapons";
import { t } from "../core/words";



/**
 * Every kind of zombie. Hounds, the Butcher and the bosses only come in their special rounds.
 */
export type TZombieKind = "walker" | "runner" | "crawler" | "bloater" | "brute" | "spitter" | "screamer" | "leaper" | "riot" | "ember" | "gravecaller" | "hound" | "butcher" | "boss" | "matriarch" | "sawyer";

/**
 * What a zombie throws: globs of acid that burn where they land, or chunks of rubble.
 */
export type TProjectile = "acid" | "rock";

/**
 * What makes a kind of zombie different. Health, speed and damage multiply the round's values,
 * so every kind toughens as the rounds go on.
 */
export interface TZombieSpec {
  readonly kind: TZombieKind;
  readonly name: string;
  /** Multiplies the round's zombie health */
  readonly health: number;
  /** Multiplies the round's walking speed */
  readonly speed: number;
  /** Multiplies a zombie's hit on the player */
  readonly damage: number;
  /** Body radius for crowding and walls, in world units */
  readonly radius: number;
  /** How far from its drawn body's middle bullets still hit it */
  readonly hitRadius: number;
  /** Multiplies the points a kill earns */
  readonly points: number;
  /** The earliest regular round it's fair in, or `null` for one that only comes in special rounds */
  readonly firstRound: TNullable<number>;
  /** How often it's picked among the kinds a round allows */
  readonly weight: number;
  /** Multiplies damage from in front of it, or 1 for no armor */
  readonly frontArmor: number;
  /** How hard it is to shove: 1 for a walker, more for heavier zombies */
  readonly mass: number;
  /** Its special attacks, if any */
  readonly moves: TMoveSet;
  /** What it spits or throws, for those that do */
  readonly projectile?: TProjectile;
  /** How near it comes to a player it can see, for those that fight from afar */
  readonly keepAway?: number;
  /** Whether it's a boss: its health shows in a bar across the screen */
  readonly boss?: boolean;
  /** Whether it burns the whole time: fire does nothing to it, and it leaves a pool of it behind */
  readonly fiery?: boolean;
  /** How fast it turns, in radians per second, for one slow enough to get behind */
  readonly turning?: number;
  /** What it calls up from the ground, for one that summons */
  readonly calls?: TZombieKind;
  /** What to know about it, told as it first appears in a run */
  readonly tip?: string;
}

/**
 * What each thing zombies throw does where it lands, and how it flies: its splash, its speed in
 * world units a second, and how high it arcs.
 */
export const PROJECTILES: Readonly<Record<TProjectile, { readonly blast: TBlast; readonly speed: number; readonly peak: number }>> = {
  acid: { blast: { radius: 26, damage: 0, playerDamage: 12 }, speed: 230, peak: 34 },
  rock: { blast: { radius: 34, damage: 0, playerDamage: 16 }, speed: 300, peak: 46 },
};

/**
 * A brute's charge: a short warning, then a dash at the player it can see.
 */
const BRUTE_CHARGE = { range: 220, minRange: 60, windup: 0.8, duration: 0.9, recover: 0.9, cooldown: 3.5 } as const;

/**
 * Every kind of zombie, from the baseline walker up.
 */
export const ZOMBIES: Readonly<Record<TZombieKind, TZombieSpec>> = {
  walker: { kind: "walker", name: t("Walker"), health: 1, speed: 1, damage: 1, radius: 9, hitRadius: 13, points: 1, firstRound: 1, weight: 10, frontArmor: 1, mass: 1, moves: {} },
  runner: { kind: "runner", name: t("Runner"), health: 0.6, speed: 1.75, damage: 0.8, radius: 8, hitRadius: 11, points: 1.2, firstRound: 2, weight: 4, frontArmor: 1, mass: 0.8, moves: {} },
  crawler: { kind: "crawler", name: t("Crawler"), health: 0.8, speed: 0.75, damage: 0.8, radius: 8, hitRadius: 9, points: 1.3, firstRound: 3, weight: 3, frontArmor: 1, mass: 1.3, moves: {} },
  bloater: { kind: "bloater", name: t("Bloater"), health: 2, speed: 0.75, damage: 1.2, radius: 11, hitRadius: 16, points: 1.5, firstRound: 4, weight: 2, frontArmor: 1, mass: 2.4, moves: {}, tip: t("Bursts into acid as it falls") },
  brute: { kind: "brute", name: t("Brute"), health: 6, speed: 0.85, damage: 2.5, radius: 13, hitRadius: 19, points: 4, firstRound: 8, weight: 1, frontArmor: 0.35, mass: 3.5, moves: { charge: BRUTE_CHARGE }, tip: t("Charges, and armored in front: hit its back") },
  // Hangs back and spits acid that burns where it lands.
  spitter: {
    kind: "spitter",
    name: t("Spitter"),
    health: 0.8,
    speed: 0.9,
    damage: 0.6,
    radius: 9,
    hitRadius: 14,
    points: 1.6,
    firstRound: 4,
    weight: 2,
    frontArmor: 1,
    mass: 1.2,
    moves: { spit: { range: 300, minRange: 50, windup: 0.55, duration: 0, recover: 0.5, cooldown: 2.6 } },
    projectile: "acid",
    keepAway: 170,
    tip: t("Spits acid from afar"),
  },
  // Fragile, but its scream sends every zombie around into a frenzy: kill it first.
  screamer: {
    kind: "screamer",
    name: t("Screamer"),
    health: 0.7,
    speed: 1.25,
    damage: 0.6,
    radius: 8,
    hitRadius: 12,
    points: 2,
    firstRound: 8,
    weight: 1,
    frontArmor: 1,
    mass: 0.8,
    moves: { scream: { range: 240, minRange: 0, windup: 0.8, duration: 0, recover: 0.8, cooldown: 7 } },
    tip: t("Its scream sends the rest into a frenzy"),
  },
  // Crouches, then springs at where the player stood: step aside, and it lands in the open.
  leaper: {
    kind: "leaper",
    name: t("Leaper"),
    health: 0.8,
    speed: 1.15,
    damage: 1,
    radius: 8,
    hitRadius: 12,
    points: 1.6,
    firstRound: 4,
    weight: 2.5,
    frontArmor: 1,
    mass: 0.9,
    moves: { leap: { range: 210, minRange: 60, windup: 0.5, duration: 0.5, recover: 0.7, cooldown: 2.8 } },
    tip: t("Springs at where you stand: keep moving"),
  },
  // Behind a shield that stops nearly everything: get round it, blast it or burn it.
  riot: {
    kind: "riot",
    name: t("Riot guard"),
    health: 1.8,
    speed: 0.8,
    damage: 1.3,
    radius: 10,
    hitRadius: 15,
    points: 2.2,
    firstRound: 8,
    weight: 1.6,
    frontArmor: 0.2,
    mass: 2.2,
    moves: {},
    turning: 1.5,
    tip: t("Its shield stops shots from the front: get behind it"),
  },
  // Always alight, and leaves the ground burning where it falls.
  ember: {
    kind: "ember",
    name: t("Ember"),
    health: 1.2,
    speed: 1.05,
    damage: 1.1,
    radius: 9,
    hitRadius: 13,
    points: 1.7,
    firstRound: 6,
    weight: 1.8,
    frontArmor: 1,
    mass: 1,
    moves: {},
    fiery: true,
    tip: t("Fireproof, and leaves the ground burning"),
  },
  // Keeps its distance and raises the dead for as long as it's left to.
  gravecaller: {
    kind: "gravecaller",
    name: t("Gravecaller"),
    health: 1.7,
    speed: 0.8,
    damage: 0.8,
    radius: 9,
    hitRadius: 15,
    points: 3.5,
    firstRound: 8,
    weight: 0.8,
    frontArmor: 1,
    mass: 1.3,
    moves: { summon: { range: 420, minRange: 0, windup: 1.3, duration: 0, recover: 0.9, cooldown: 7.5, count: 3 } },
    keepAway: 230,
    calls: "walker",
    tip: t("Raises the dead until you stop it"),
  },
  hound: { kind: "hound", name: t("Hound"), health: 0.7, speed: 2.1, damage: 0.6, radius: 8, hitRadius: 11, points: 1.2, firstRound: null, weight: 0, frontArmor: 1, mass: 0.6, moves: {} },
  // A mini-boss that comes with its own round's wave, and drops a cache when it falls.
  butcher: {
    kind: "butcher",
    name: t("Butcher"),
    health: 14,
    speed: 1.1,
    damage: 3,
    radius: 16,
    hitRadius: 24,
    points: 25,
    firstRound: null,
    weight: 0,
    frontArmor: 0.6,
    mass: 6,
    moves: {
      charge: { range: 260, minRange: 80, windup: 0.7, duration: 0.9, recover: 0.7, cooldown: 2.6 },
      slam: { range: 60, minRange: 0, windup: 0.9, duration: 0, recover: 1, cooldown: 2.4 },
    },
    boss: true,
  },
  boss: {
    kind: "boss",
    name: t("Hulk"),
    health: 40,
    speed: 0.8,
    damage: 4,
    radius: 22,
    hitRadius: 32,
    points: 50,
    firstRound: null,
    weight: 0,
    frontArmor: 0.5,
    mass: 10,
    moves: {
      charge: { range: 320, minRange: 100, windup: 1, duration: 1.1, recover: 1, cooldown: 3 },
      slam: { range: 70, minRange: 0, windup: 1.1, duration: 0, recover: 1.2, cooldown: 2.5 },
      // It tears up the ground and hurls the rubble in a fan.
      volley: { range: 340, minRange: 120, windup: 1, duration: 0, recover: 0.9, cooldown: 3, count: 3, spread: 0.6 },
    },
    projectile: "rock",
    boss: true,
  },
  // The second boss: a vast spitter that sprays acid in fans and calls bloaters to her.
  matriarch: {
    kind: "matriarch",
    name: t("Matriarch"),
    health: 36,
    speed: 0.7,
    damage: 3.5,
    radius: 22,
    hitRadius: 30,
    points: 50,
    firstRound: null,
    weight: 0,
    frontArmor: 1,
    mass: 10,
    moves: {
      volley: { range: 360, minRange: 40, windup: 0.9, duration: 0, recover: 0.8, cooldown: 2.4, count: 5, spread: 0.9 },
      summon: { range: 500, minRange: 0, windup: 1.2, duration: 0, recover: 1, cooldown: 9, count: 3 },
    },
    projectile: "acid",
    keepAway: 200,
    calls: "bloater",
    boss: true,
  },
  // The third boss: quick for his size, he never stops coming, and jumps at whoever runs.
  sawyer: {
    kind: "sawyer",
    name: t("Sawyer"),
    health: 34,
    speed: 1.05,
    damage: 3.2,
    radius: 20,
    hitRadius: 30,
    points: 50,
    firstRound: null,
    weight: 0,
    frontArmor: 0.75,
    mass: 9,
    moves: {
      charge: { range: 300, minRange: 60, windup: 0.75, duration: 1.2, recover: 0.8, cooldown: 1.8 },
      leap: { range: 340, minRange: 150, windup: 0.9, duration: 0.65, recover: 1.1, cooldown: 2.6 },
    },
    boss: true,
  },
};

/**
 * The bosses that take turns to end a round: the Hulk, the Matriarch, the Sawyer, and round again, starting with
 * whichever the run's cast says.
 */
export const BOSSES: readonly TZombieKind[] = ["boss", "matriarch", "sawyer"];

/**
 * How often the special rounds come: hounds every so many, a boss every so many instead, and the Butcher on one of every
 * ten.
 */
export const SPECIAL_ROUNDS = { hounds: 5, boss: 10, butcher: 7 } as const;

/**
 * Checks whether a kind is special: a boss, or one the player is warned of as it first turns up.
 *
 * @param kind The kind
 * @returns Whether it is
 */
export function isSpecial(kind: TZombieKind): boolean {
  return isBoss(kind) || ZOMBIES[kind].tip !== undefined;
}

/**
 * Checks whether a kind is a boss: the Butcher, the Hulk, the Matriarch or the Sawyer. Bosses shrug off
 * instakills, nukes and flinching, and fall with the biggest moment.
 *
 * @param kind The kind
 * @returns Whether it's a boss
 */
export function isBoss(kind: TZombieKind): boolean {
  return ZOMBIES[kind].boss === true;
}
