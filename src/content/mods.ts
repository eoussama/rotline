import type { TFireKind, TGunFire, TGunSpec } from "./weapons";

import { addCrit } from "../core/crit";
import { t } from "../core/words";
import { BURSTING } from "./weapons";



/**
 * Every mod: a rule a gun's shots follow for good, bought at the bench when the gun reaches a new
 * tier, in place of a stat upgrade.
 */
export type TModId = "ricochet" | "incendiary" | "explosive" | "splinter" | "chain" | "frost" | "hammer" | "scavenger" | "cluster" | "heavyShells" | "wildfire" | "nozzle"
  | "seeker" | "keen" | "executioner" | "midas" | "doubleTap" | "slipstream" | "vacuum" | "shatter";

/**
 * The stats a mod changes: a gun's damage, how long its shots fly, and how they fire.
 */
export type TModded = Pick<TGunSpec, "damage" | "bulletLife" | "fire">;

/**
 * A mod: what it's called, what it does, the guns it fits, and how it changes them.
 */
export interface TModSpec {
  readonly name: string;
  readonly description: string;
  /** The kinds of shot it fits */
  readonly kinds: readonly TFireKind[];
  /** Whether it fits a gun beyond its kind of shot, such as only guns with a deep magazine */
  readonly fits?: (gun: TGunSpec) => boolean;
  /** Changes the gun's base stats, before its upgrades, so upgrades grow what it adds */
  readonly apply: (stats: TModded) => TModded;
}

/**
 * Changes how a gun fires.
 *
 * @param stats The gun's stats
 * @param fire What to change on how it fires
 * @returns The stats
 */
export function firing<T extends TModded>(stats: T, fire: Partial<TGunFire>): T {
  return { ...stats, fire: { ...stats.fire, ...fire } };
}

/**
 * Every mod.
 */
export const MODS: Readonly<Record<TModId, TModSpec>> = {
  ricochet: {
    name: t("Ricochet rounds"),
    description: t("Shots glance off walls twice more"),
    kinds: ["bullet"],
    apply: stats => firing(stats, { bounces: (stats.fire.bounces ?? 0) + 2 }),
  },
  incendiary: {
    name: t("Dragon's breath"),
    description: t("Hits set zombies burning"),
    kinds: ["bullet", "beam", "shell", "rocket", "arc"],
    // A shot that's all burst sets alight all it catches; a bullet, what it hits.
    apply: stats => (BURSTING.includes(stats.fire.kind) && stats.fire.blast
      ? firing(stats, { blast: { ...stats.fire.blast, burn: { seconds: 3, perSecond: stats.fire.blast.damage * 0.2 } } })
      : firing(stats, { burn: { seconds: 2.5, perSecond: stats.damage * 0.6 } })),
  },
  explosive: {
    name: t("Explosive tips"),
    description: t("Hits burst in a small blast"),
    kinds: ["bullet", "beam"],
    apply: stats => firing(stats, { blast: { radius: 34, damage: stats.damage * 0.6, playerDamage: 0, rivalDamage: 2.5 } }),
  },
  splinter: {
    name: t("Splinter shot"),
    description: t("A shot that kills splits in two"),
    kinds: ["bullet"],
    apply: stats => firing(stats, { split: 2 }),
  },
  chain: {
    name: t("Arc rounds"),
    description: t("Hits arc to two zombies nearby"),
    kinds: ["bullet", "beam"],
    apply: stats => firing(stats, { chain: { count: 2, reach: 90, share: 0.5 } }),
  },
  frost: {
    name: t("Frost rounds"),
    description: t("Hits slow zombies to half speed"),
    kinds: ["bullet", "beam", "arc"],
    apply: stats => firing(stats, { chill: { seconds: 1.5, slow: 0.5 } }),
  },
  hammer: {
    name: t("Hammer round"),
    description: t("A magazine's last round hits four times as hard"),
    kinds: ["bullet", "beam"],
    fits: gun => gun.magazine >= 6,
    apply: stats => firing(stats, { lastRound: 4 }),
  },
  scavenger: {
    name: t("Scavenger"),
    description: t("Kills put a round back in the magazine"),
    kinds: ["bullet", "beam", "flame", "arc"],
    apply: stats => firing(stats, { refund: true }),
  },
  cluster: {
    name: t("Cluster shells"),
    description: t("Bursts scatter four bomblets"),
    kinds: BURSTING,
    apply: stats => (stats.fire.blast ? firing(stats, { blast: { ...stats.fire.blast, cluster: 4 } }) : stats),
  },
  heavyShells: {
    name: t("Heavy shells"),
    description: t("Bursts reach a third farther"),
    kinds: BURSTING,
    apply: stats => (stats.fire.blast ? firing(stats, { blast: { ...stats.fire.blast, radius: stats.fire.blast.radius * 1.35 } }) : stats),
  },
  wildfire: {
    name: t("Wildfire"),
    description: t("A zombie that burns to death sets those around it alight"),
    kinds: ["flame"],
    fits: gun => gun.fire.burn !== undefined,
    apply: stats => (stats.fire.burn ? firing(stats, { burn: { ...stats.fire.burn, spreads: true } }) : stats),
  },
  nozzle: {
    name: t("Long nozzle"),
    description: t("Its stream reaches half again as far"),
    kinds: ["flame"],
    apply: stats => ({ ...stats, bulletLife: stats.bulletLife * 1.5 }),
  },
  seeker: {
    name: t("Seeker rounds"),
    description: t("Shots bend toward zombies near their path"),
    kinds: ["bullet", "rocket"],
    apply: stats => firing(stats, { homing: 5 }),
  },
  keen: {
    name: t("Keen rounds"),
    description: t("One hit in five more is critical, and critical hits land harder"),
    kinds: ["bullet", "beam", "arc"],
    apply: stats => firing(stats, { crit: addCrit({ chance: 0.2, times: 0.5 }, stats.fire.crit) }),
  },
  executioner: {
    name: t("Executioner"),
    description: t("Hits finish off zombies under a quarter of their health, bosses aside"),
    kinds: ["bullet", "beam", "flame", "arc"],
    apply: stats => firing(stats, { execute: 0.25 }),
  },
  midas: {
    name: t("Midas rounds"),
    description: t("Its kills pay half again as many points"),
    kinds: ["bullet", "beam", "flame", "arc"],
    apply: stats => firing(stats, { midas: 0.5 }),
  },
  doubleTap: {
    name: t("Double tap"),
    description: t("Every third shot fires another, free"),
    kinds: ["bullet", "beam"],
    apply: stats => firing(stats, { echo: 3 }),
  },
  slipstream: {
    name: t("Slipstream"),
    description: t("Shots hit harder the farther they fly, up to twice as hard"),
    kinds: ["bullet"],
    fits: gun => gun.bulletSpeed * gun.bulletLife >= 400,
    apply: stats => firing(stats, { slipstream: 2 }),
  },
  vacuum: {
    name: t("Vacuum shells"),
    description: t("Shells drag zombies in before they burst"),
    kinds: BURSTING,
    fits: gun => gun.fire.blast?.pull === undefined,
    apply: stats => (stats.fire.blast ? firing(stats, { blast: { ...stats.fire.blast, pull: { radius: stats.fire.blast.radius * 1.7, seconds: 0.55, speed: 240 } } }) : stats),
  },
  shatter: {
    name: t("Shatter"),
    description: t("Chilled zombies it kills burst into shards of ice"),
    kinds: ["flame"],
    fits: gun => gun.fire.chill !== undefined,
    apply: stats => firing(stats, { shatter: { radius: 70, share: 14 } }),
  },
};

/**
 * Lists the mods that fit a gun.
 *
 * @param gun The gun
 * @returns The mods
 */
export function modsFor(gun: TGunSpec): TModId[] {
  return (Object.keys(MODS) as TModId[]).filter((id) => {
    const { kinds, fits } = MODS[id];

    return kinds.includes(gun.fire.kind) && (fits?.(gun) ?? true);
  });
}
