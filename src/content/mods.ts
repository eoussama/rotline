import type { TFireKind, TGunFire, TGunSpec } from "./weapons";



/**
 * Every mod: a rule a gun's shots follow for good, bought at the bench when the gun reaches a new
 * tier, in place of a stat upgrade.
 */
export type TModId = "ricochet" | "incendiary" | "explosive" | "splinter" | "chain" | "frost" | "hammer" | "scavenger" | "cluster" | "heavyShells" | "wildfire" | "nozzle";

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
function firing(stats: TModded, fire: Partial<TGunFire>): TModded {
  return { ...stats, fire: { ...stats.fire, ...fire } };
}

/**
 * Every mod.
 */
export const MODS: Readonly<Record<TModId, TModSpec>> = {
  ricochet: {
    name: "Ricochet rounds",
    description: "Shots glance off walls twice more",
    kinds: ["bullet"],
    apply: stats => firing(stats, { bounces: (stats.fire.bounces ?? 0) + 2 }),
  },
  incendiary: {
    name: "Dragon's breath",
    description: "Hits set zombies burning",
    kinds: ["bullet", "beam", "shell"],
    // A shell's burst sets alight all it catches; a bullet, what it hits.
    apply: stats => (stats.fire.kind === "shell" && stats.fire.blast
      ? firing(stats, { blast: { ...stats.fire.blast, burn: { seconds: 3, perSecond: stats.fire.blast.damage * 0.2 } } })
      : firing(stats, { burn: { seconds: 2.5, perSecond: stats.damage * 0.6 } })),
  },
  explosive: {
    name: "Explosive tips",
    description: "Hits burst in a small blast",
    kinds: ["bullet", "beam"],
    apply: stats => firing(stats, { blast: { radius: 34, damage: stats.damage * 0.6, playerDamage: 0 } }),
  },
  splinter: {
    name: "Splinter shot",
    description: "A shot that kills splits in two",
    kinds: ["bullet"],
    apply: stats => firing(stats, { split: 2 }),
  },
  chain: {
    name: "Arc rounds",
    description: "Hits arc to two zombies nearby",
    kinds: ["bullet", "beam"],
    apply: stats => firing(stats, { chain: { count: 2, reach: 90, share: 0.5 } }),
  },
  frost: {
    name: "Frost rounds",
    description: "Hits slow zombies to half speed",
    kinds: ["bullet", "beam"],
    apply: stats => firing(stats, { chill: { seconds: 1.5, slow: 0.5 } }),
  },
  hammer: {
    name: "Hammer round",
    description: "A magazine's last round hits four times as hard",
    kinds: ["bullet", "beam"],
    fits: gun => gun.magazine >= 6,
    apply: stats => firing(stats, { lastRound: 4 }),
  },
  scavenger: {
    name: "Scavenger",
    description: "Kills put a round back in the magazine",
    kinds: ["bullet", "beam", "flame"],
    apply: stats => firing(stats, { refund: true }),
  },
  cluster: {
    name: "Cluster shells",
    description: "Bursts scatter four bomblets",
    kinds: ["shell"],
    apply: stats => (stats.fire.blast ? firing(stats, { blast: { ...stats.fire.blast, cluster: 4 } }) : stats),
  },
  heavyShells: {
    name: "Heavy shells",
    description: "Bursts reach a third farther",
    kinds: ["shell"],
    apply: stats => (stats.fire.blast ? firing(stats, { blast: { ...stats.fire.blast, radius: stats.fire.blast.radius * 1.35 } }) : stats),
  },
  wildfire: {
    name: "Wildfire",
    description: "A zombie that burns to death sets those around it alight",
    kinds: ["flame"],
    apply: stats => (stats.fire.burn ? firing(stats, { burn: { ...stats.fire.burn, spreads: true } }) : stats),
  },
  nozzle: {
    name: "Long nozzle",
    description: "Flames reach half again as far",
    kinds: ["flame"],
    apply: stats => ({ ...stats, bulletLife: stats.bulletLife * 1.5 }),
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
