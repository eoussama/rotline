import type { TNullable } from "@eoussama/core";
import type { TExplosive } from "../content/explosives";
import type { TGunId } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";

import { isDefined } from "@eoussama/core";

import { EXPLOSIVES } from "../content/explosives";
import { GUNS } from "../content/weapons";
import { points } from "./format";



/**
 * How a run went, counted as it's played, for the game-over screen and the milestones.
 */
export interface TRunStats {
  /** The highest round reached */
  readonly round: number;
  readonly kills: number;
  /** Elites felled */
  readonly elites: number;
  /** The bosses felled, the Butcher among them, in the order they fell */
  readonly bosses: readonly TZombieKind[];
  /** Bullets and pellets fired, and how many of them struck a zombie */
  readonly shots: number;
  readonly hits: number;
  /** Shots fired by each gun, for the one used most */
  readonly shotsByGun: Readonly<Partial<Record<TGunId, number>>>;
  /** Melee swings, and how many landed */
  readonly swings: number;
  readonly strikes: number;
  /** Grenades thrown and sensor bombs planted */
  readonly explosives: Readonly<Record<TExplosive, number>>;
  readonly damageTaken: number;
  readonly healed: number;
  /** Levels bought at the bench, mods fitted and guns evolved */
  readonly upgrades: number;
  readonly mods: number;
  readonly evolutions: number;
  /** The highest level a gun reached */
  readonly bestLevel: number;
  /** Perk ranks bought */
  readonly perks: number;
  readonly doors: number;
  readonly boxSpins: number;
  readonly coins: number;
  /** Points spent on anything */
  readonly spent: number;
  readonly bestCombo: number;
  /** Rounds cleared that came with a modifier */
  readonly modifiedRounds: number;
}

/**
 * Something that happened in a run, which the stats count.
 */
export type TRunEvent
  = | { readonly kind: "round"; readonly round: number }
    | { readonly kind: "cleared"; readonly modified: boolean }
    | { readonly kind: "kill"; readonly zombie: TZombieKind; readonly elite: boolean; readonly boss: boolean }
    | { readonly kind: "shot"; readonly gun: TGunId; readonly pellets: number }
    | { readonly kind: "hit" }
    | { readonly kind: "swing"; readonly landed: boolean }
    | { readonly kind: "explosive"; readonly explosive: TExplosive }
    | { readonly kind: "hurt"; readonly amount: number }
    | { readonly kind: "heal"; readonly amount: number }
    | { readonly kind: "upgrade"; readonly level: number }
    | { readonly kind: "mod"; readonly level: number }
    | { readonly kind: "evolve"; readonly level: number }
    | { readonly kind: "perk" }
    | { readonly kind: "door" }
    | { readonly kind: "spin" }
    | { readonly kind: "coin" }
    | { readonly kind: "spend"; readonly points: number }
    | { readonly kind: "refund"; readonly points: number }
    | { readonly kind: "combo"; readonly combo: number };

/**
 * A run's stats before anything happens.
 *
 * @returns The stats
 */
export function createStats(): TRunStats {
  return {
    round: 0,
    kills: 0,
    elites: 0,
    bosses: [],
    shots: 0,
    hits: 0,
    shotsByGun: {},
    swings: 0,
    strikes: 0,
    explosives: { grenade: 0, mine: 0 },
    damageTaken: 0,
    healed: 0,
    upgrades: 0,
    mods: 0,
    evolutions: 0,
    bestLevel: 0,
    perks: 0,
    doors: 0,
    boxSpins: 0,
    coins: 0,
    spent: 0,
    bestCombo: 0,
    modifiedRounds: 0,
  };
}

/**
 * Counts something that happened into a run's stats.
 *
 * @param stats The stats so far
 * @param event What happened
 * @returns The stats with it counted
 */
export function countEvent(stats: TRunStats, event: TRunEvent): TRunStats {
  switch (event.kind) {
    case "round":
      return { ...stats, round: Math.max(stats.round, event.round) };

    case "cleared":
      return event.modified ? { ...stats, modifiedRounds: stats.modifiedRounds + 1 } : stats;

    case "kill":
      return {
        ...stats,
        kills: stats.kills + 1,
        elites: stats.elites + (event.elite ? 1 : 0),
        bosses: event.boss ? [...stats.bosses, event.zombie] : stats.bosses,
      };

    case "shot":
      return {
        ...stats,
        shots: stats.shots + event.pellets,
        shotsByGun: { ...stats.shotsByGun, [event.gun]: (stats.shotsByGun[event.gun] ?? 0) + event.pellets },
      };

    case "hit":
      return { ...stats, hits: stats.hits + 1 };

    case "swing":
      return { ...stats, swings: stats.swings + 1, strikes: stats.strikes + (event.landed ? 1 : 0) };

    case "explosive":
      return { ...stats, explosives: { ...stats.explosives, [event.explosive]: stats.explosives[event.explosive] + 1 } };

    case "hurt":
      return { ...stats, damageTaken: stats.damageTaken + Math.max(0, event.amount) };

    case "heal":
      return { ...stats, healed: stats.healed + Math.max(0, event.amount) };

    case "upgrade":
      return { ...stats, upgrades: stats.upgrades + 1, bestLevel: Math.max(stats.bestLevel, event.level) };

    case "mod":
      return { ...stats, mods: stats.mods + 1, bestLevel: Math.max(stats.bestLevel, event.level) };

    case "evolve":
      return { ...stats, evolutions: stats.evolutions + 1, bestLevel: Math.max(stats.bestLevel, event.level) };

    case "perk":
      return { ...stats, perks: stats.perks + 1 };

    case "door":
      return { ...stats, doors: stats.doors + 1 };

    case "spin":
      return { ...stats, boxSpins: stats.boxSpins + 1 };

    case "coin":
      return { ...stats, coins: stats.coins + 1 };

    case "spend":
      return { ...stats, spent: stats.spent + Math.max(0, event.points) };

    case "refund":
      return { ...stats, spent: Math.max(0, stats.spent - event.points) };

    case "combo":
      return { ...stats, bestCombo: Math.max(stats.bestCombo, event.combo) };
  }
}

/**
 * Gets the share of shots that struck, never past all of them, though one bullet can strike more
 * than one zombie.
 *
 * @param stats The stats
 * @returns The share, from 0 to 1
 */
export function accuracy(stats: TRunStats): number {
  return stats.shots > 0 ? Math.min(1, stats.hits / stats.shots) : 0;
}

/**
 * Finds the gun the player fired most.
 *
 * @param stats The stats
 * @returns The gun, or `null` if none was fired
 */
export function favoriteGun(stats: TRunStats): TNullable<TGunId> {
  let best: TNullable<TGunId> = null;

  for (const [gun, shots] of Object.entries(stats.shotsByGun) as [TGunId, number][]) {
    if (best === null || shots > (stats.shotsByGun[best] ?? 0)) {
      best = gun;
    }
  }

  return best;
}

/**
 * A line of the game-over screen's details: its name, and its value as shown.
 */
export type TStatRow = readonly [string, string];

/**
 * Lists how a run went in detail, for the game-over screen: how it shot, what it felled, what it
 * took and gave back, and what it built up.
 *
 * @param stats The stats
 * @returns The rows, in reading order
 */
export function statRows(stats: TRunStats): readonly TStatRow[] {
  const favorite = favoriteGun(stats);

  return [
    ["Accuracy", `${Math.round(accuracy(stats) * 100)}%`],
    ["Bullets fired", points(stats.shots)],
    ["Favorite gun", isDefined(favorite) ? GUNS[favorite].name : "None"],
    ["Melee hits", points(stats.strikes)],
    ["Elites felled", points(stats.elites)],
    ["Bosses felled", points(stats.bosses.length)],
    [`${EXPLOSIVES.grenade.plural} thrown`, points(stats.explosives.grenade)],
    [`${EXPLOSIVES.mine.plural} set`, points(stats.explosives.mine)],
    ["Damage taken", points(stats.damageTaken)],
    ["Health restored", points(stats.healed)],
    ["Upgrades", points(stats.upgrades)],
    ["Mods", points(stats.mods)],
    ["Evolutions", points(stats.evolutions)],
    ["Best gun level", points(stats.bestLevel)],
    ["Perks bought", points(stats.perks)],
    ["Doors opened", points(stats.doors)],
    ["Box spins", points(stats.boxSpins)],
    ["Points spent", points(stats.spent)],
    ["Modifier rounds", points(stats.modifiedRounds)],
  ];
}
