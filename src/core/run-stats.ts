import type { TNullable } from "@eoussama/core";
import type { TExplosive } from "../content/explosives";
import type { TGunId } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";

import { isDefined } from "@eoussama/core";

import { GUNS } from "../content/weapons";
import { isBoss } from "../content/zombies";
import { percent, points } from "./format";
import { t } from "./words";



/**
 * How a run went, counted as it's played, for the game-over screen and the milestones.
 */
export interface TRunStats {
  /** The highest round reached */
  readonly round: number;
  readonly kills: number;
  /** Seconds spent on their feet */
  readonly seconds: number;
  /** Zombies killed, by kind */
  readonly kinds: Readonly<Partial<Record<TZombieKind, number>>>;
  /** Elites felled */
  readonly elites: number;
  /** The bosses felled, the Butcher among them */
  readonly bosses: number;
  /** Zombies felled with a melee weapon */
  readonly felled: number;
  /** Zombies killed by blasts, and run over */
  readonly blown: number;
  readonly ranOver: number;
  /** Critical hits landed */
  readonly criticals: number;
  /** Round goals met */
  readonly goals: number;
  /** Times the survivor's ability was used */
  readonly abilities: number;
  /** Bullets and pellets fired, and how many of them struck a zombie */
  readonly shots: number;
  readonly hits: number;
  /** Shots fired by each gun, for the one used most */
  readonly shotsByGun: Readonly<Partial<Record<TGunId, number>>>;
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
  /** Times the player got out of town */
  readonly escapes: number;
  readonly boxSpins: number;
  readonly coins: number;
  /** Points spent on anything */
  readonly spent: number;
  readonly bestCombo: number;
  /** Times the player paid to get back up */
  readonly revives: number;
  /** Teammates helped back up */
  readonly helps: number;
}

/**
 * Something that happened in a run, which its stats and its rounds' goals count.
 */
export type TRunEvent
  = | { readonly kind: "round"; readonly round: number }
    | { readonly kind: "kill"; readonly zombie: TZombieKind; readonly elite: boolean }
    | { readonly kind: "shot"; readonly gun: TGunId; readonly pellets: number }
    | { readonly kind: "hit" }
    | { readonly kind: "critical"; readonly count: number }
    | { readonly kind: "blown"; readonly count: number }
    | { readonly kind: "felled"; readonly count: number }
    | { readonly kind: "ranOver" }
    | { readonly kind: "time"; readonly seconds: number }
    | { readonly kind: "goal" }
    | { readonly kind: "ability" }
    | { readonly kind: "explosive"; readonly explosive: TExplosive }
    | { readonly kind: "hurt"; readonly amount: number }
    | { readonly kind: "heal"; readonly amount: number }
    | { readonly kind: "upgrade"; readonly level: number }
    | { readonly kind: "mod"; readonly level: number }
    | { readonly kind: "evolve"; readonly level: number }
    | { readonly kind: "perk" }
    | { readonly kind: "door" }
    | { readonly kind: "escape" }
    | { readonly kind: "revive" }
    | { readonly kind: "help" }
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
    seconds: 0,
    kinds: {},
    elites: 0,
    bosses: 0,
    felled: 0,
    blown: 0,
    ranOver: 0,
    criticals: 0,
    goals: 0,
    abilities: 0,
    shots: 0,
    hits: 0,
    shotsByGun: {},
    explosives: { grenade: 0, mine: 0 },
    damageTaken: 0,
    healed: 0,
    upgrades: 0,
    mods: 0,
    evolutions: 0,
    bestLevel: 0,
    perks: 0,
    doors: 0,
    escapes: 0,
    boxSpins: 0,
    coins: 0,
    spent: 0,
    bestCombo: 0,
    revives: 0,
    helps: 0,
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

    case "kill":
      return {
        ...stats,
        kills: stats.kills + 1,
        kinds: { ...stats.kinds, [event.zombie]: (stats.kinds[event.zombie] ?? 0) + 1 },
        elites: stats.elites + (event.elite ? 1 : 0),
        bosses: stats.bosses + (isBoss(event.zombie) ? 1 : 0),
      };

    case "shot":
      return {
        ...stats,
        shots: stats.shots + event.pellets,
        shotsByGun: { ...stats.shotsByGun, [event.gun]: (stats.shotsByGun[event.gun] ?? 0) + event.pellets },
      };

    case "hit":
      return { ...stats, hits: stats.hits + 1 };

    case "critical":
      return { ...stats, criticals: stats.criticals + event.count };

    case "time":
      return { ...stats, seconds: stats.seconds + event.seconds };

    case "blown":
      return { ...stats, blown: stats.blown + event.count };

    case "ranOver":
      return { ...stats, ranOver: stats.ranOver + 1 };

    case "felled":
      return { ...stats, felled: stats.felled + event.count };

    case "goal":
      return { ...stats, goals: stats.goals + 1 };

    case "ability":
      return { ...stats, abilities: stats.abilities + 1 };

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

    case "revive":
      return { ...stats, revives: stats.revives + 1 };

    case "help":
      return { ...stats, helps: stats.helps + 1 };

    case "escape":
      return { ...stats, escapes: stats.escapes + 1 };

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
    // Another device may have told of a gun there's no such thing as.
    if (!Object.hasOwn(GUNS, gun)) {
      continue;
    }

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
 * What a stat reads when there's nothing to tell.
 */
const NOTHING = "0";

/**
 * Lists how a run went in detail, for the game-over screen: how it shot, what it felled, what it
 * took and gave back, and what it built up. What never happened is left out.
 *
 * @param stats The stats
 * @returns The rows, in reading order
 */
export function statRows(stats: TRunStats): readonly TStatRow[] {
  const favorite = favoriteGun(stats);

  const rows: readonly TStatRow[] = [
    [t("Accuracy"), percent(accuracy(stats))],
    [t("Bullets fired"), points(stats.shots)],
    ...(isDefined(favorite) ? [[t("Favorite gun"), GUNS[favorite].name] as const] : []),
    [t("Critical hits"), points(stats.criticals)],
    [t("Melee kills"), points(stats.felled)],
    [t("Blast kills"), points(stats.blown)],
    [t("Run over"), points(stats.ranOver)],
    [t("Elites felled"), points(stats.elites)],
    [t("Bosses felled"), points(stats.bosses)],
    [t("Grenades thrown"), points(stats.explosives.grenade)],
    [t("Sensor bombs set"), points(stats.explosives.mine)],
    [t("Damage taken"), points(stats.damageTaken)],
    [t("Health restored"), points(stats.healed)],
    [t("Upgrades"), points(stats.upgrades)],
    [t("Mods"), points(stats.mods)],
    [t("Evolutions"), points(stats.evolutions)],
    [t("Best gun level"), points(stats.bestLevel)],
    [t("Perks bought"), points(stats.perks)],
    [t("Doors opened"), points(stats.doors)],
    [t("Box spins"), points(stats.boxSpins)],
    [t("Points spent"), points(stats.spent)],
    [t("Goals met"), points(stats.goals)],
    [t("Abilities used"), points(stats.abilities)],
    [t("Times back up"), points(stats.revives)],
    [t("Teammates helped up"), points(stats.helps)],
  ];

  return rows.filter(([, value]) => value !== NOTHING);
}
