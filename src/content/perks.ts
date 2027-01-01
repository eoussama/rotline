import type { TDefenseId } from "./defenses";

import { percent } from "../core/format";
import { atRank } from "../core/ranks";
import { decimal, t } from "../core/words";



/**
 * The perks that each make one kind of defense better, named by it.
 */
export type TTrapPerkId = "overwatch" | "razorWire" | "pyromaniac" | "buzzsaw" | "highVoltage" | "heavyBass" | "bombardier";

/**
 * Every perk a machine sells. Each lasts the rest of the run.
 */
export type TPerkId = "quickHands" | "toughSkin" | "fleetFoot" | "packMule" | "heavyHitter" | "bloodthirst" | "afterburner" | "kickback" | "secondWind" | "footwork" | "lifeline"
  | "deadeye" | "frenzy" | "magnetism" | "tinkerer" | "berserker" | "luckyCharm" | "bloodMoney" | "packLeader" | TTrapPerkId;

/**
 * One rank of a perk: what it does then, and what it costs.
 */
export interface TPerkRank {
  readonly description: string;
  readonly price: number;
}

/**
 * A perk and its ranks, bought one after another at the same machine, each stronger and dearer.
 */
export interface TPerkSpec {
  readonly id: TPerkId;
  readonly name: string;
  readonly ranks: readonly TPerkRank[];
  /** Its machine's glow and icon color */
  readonly color: string;
}

/**
 * How much each perk changes, at each of its ranks.
 */
export const PERK_EFFECTS = {
  /** Multiplies reload times with Quick Hands */
  reload: [0.6, 0.45, 0.35, 0.28, 0.22],
  /** Multiplies the player's most health with Tough Skin */
  health: [1.75, 2.5, 3.25, 4, 5],
  /** Multiplies the player's speed with Fleet Foot */
  speed: [1.2, 1.3, 1.38, 1.44, 1.5],
  /** The most guns carried with Pack Mule */
  slots: [3, 4, 5],
  /** Multiplies knockback with Heavy Hitter, and past its second rank, the damage of every shot */
  heavy: [{ knockback: 2, damage: 1 }, { knockback: 3, damage: 1 }, { knockback: 3.5, damage: 1.1 }, { knockback: 4, damage: 1.2 }, { knockback: 4.5, damage: 1.35 }],
  /** Health each kill gives back with Bloodthirst */
  lifesteal: [3, 6, 9, 12, 16],
  /** How near a dash passes to set zombies alight with Afterburner, and how they burn */
  afterburner: [
    { radius: 28, burn: { seconds: 3, perSecond: 2 } },
    { radius: 38, burn: { seconds: 4, perSecond: 4 } },
    { radius: 46, burn: { seconds: 4.5, perSecond: 7 } },
    { radius: 54, burn: { seconds: 5, perSecond: 11 } },
    { radius: 64, burn: { seconds: 6, perSecond: 16 } },
  ],
  /** The blast a reload sets off with Kickback: how far it reaches, its damage in pistol hits, and how hard it shoves */
  kickback: [
    { radius: 80, damage: 2, push: 600 },
    { radius: 110, damage: 4, push: 750 },
    { radius: 125, damage: 7, push: 820 },
    { radius: 140, damage: 11, push: 880 },
    { radius: 160, damage: 16, push: 950 },
  ],
  /**
   * What a killing blow leaves with Second Wind: the share of health, the seconds nothing can
   * touch the player, and the blast that throws zombies back
   */
  secondWind: [
    { keep: 0.35, guard: 2, radius: 110, damage: 2, push: 700 },
    { keep: 0.6, guard: 3, radius: 150, damage: 4, push: 850 },
    { keep: 0.75, guard: 3.5, radius: 170, damage: 8, push: 900 },
    { keep: 0.9, guard: 4, radius: 190, damage: 14, push: 950 },
    { keep: 1, guard: 5, radius: 220, damage: 24, push: 1000 },
  ],
  /** The most dashes ready at once with Footwork, each spent one coming back in turn */
  dashes: [3, 4, 5, 6, 7],
  /**
   * How health comes back with Lifeline: after this many seconds unhurt, this share of the most
   * health a second, while under its cap, and back up to it
   */
  regen: [
    { delay: 5, rate: 0.03, cap: 0.4 },
    { delay: 3.5, rate: 0.05, cap: 0.7 },
    { delay: 3, rate: 0.06, cap: 0.85 },
    { delay: 2.5, rate: 0.08, cap: 1 },
    { delay: 2, rate: 0.1, cap: 1 },
  ],
  /** What Deadeye adds to the chance a shot is a critical hit, and to how many times over it hits */
  deadeye: [{ chance: 0.1, times: 0.5 }, { chance: 0.18, times: 1 }, { chance: 0.25, times: 1.5 }, { chance: 0.32, times: 2 }, { chance: 0.4, times: 3 }],
  /** How much faster guns fire for each kill with Frenzy, at most, and the seconds it lasts past the last kill */
  frenzy: [{ perKill: 0.03, most: 0.3, seconds: 4 }, { perKill: 0.04, most: 0.5, seconds: 4.5 }, { perKill: 0.05, most: 0.65, seconds: 5 }, { perKill: 0.06, most: 0.8, seconds: 5.5 }, { perKill: 0.08, most: 1, seconds: 6 }],
  /** Multiplies how far pickups fly from with Magnetism, and what ammo gives */
  magnetism: [{ reach: 2.5, ammo: 1.5 }, { reach: 4, ammo: 2 }, { reach: 6, ammo: 2.5 }, { reach: 9, ammo: 3 }, { reach: 14, ammo: 4 }],
  /** Multiplies what defenses cost with Tinkerer, and how strong and how lasting those set down are */
  tinkerer: [{ price: 0.75, strength: 1.5 }, { price: 0.65, strength: 2 }, { price: 0.55, strength: 2.6 }, { price: 0.45, strength: 3.3 }, { price: 0.35, strength: 4.2 }],
  /** Multiplies melee damage with Berserker, and the health its kills give back */
  berserker: [{ damage: 2, heal: 4 }, { damage: 3, heal: 8 }, { damage: 4.5, heal: 12 }, { damage: 6.5, heal: 16 }, { damage: 9, heal: 22 }],
  /** Multiplies how often power-ups and coins drop with Lucky Charm, and the levels a boxed gun comes with */
  luckyCharm: [{ powerUps: 1.5, coins: 1.25, levels: 1 }, { powerUps: 2, coins: 1.5, levels: 2 }, { powerUps: 2.5, coins: 1.75, levels: 3 }, { powerUps: 3, coins: 2, levels: 5 }, { powerUps: 3.5, coins: 2.5, levels: 7 }],
  /** The times a run the player can pay to get back up after dying with Blood Money */
  revives: [1, 2, 3],
  /** The pugs that come along with Pack Leader, how much more each takes, and how much harder it bites */
  packLeader: [{ pugs: 2, health: 1.25, bite: 1.15 }, { pugs: 3, health: 1.5, bite: 1.3 }, { pugs: 4, health: 1.8, bite: 1.5 }, { pugs: 5, health: 2.2, bite: 1.75 }, { pugs: 5, health: 3, bite: 2.2 }],
  /** Turrets with Overwatch: how much faster they fire, how many zombies each shot goes through, and how much farther they see */
  overwatch: [{ rate: 1.4, pierce: 1, range: 1.1 }, { rate: 1.8, pierce: 2, range: 1.2 }, { rate: 2.2, pierce: 3, range: 1.3 }, { rate: 2.7, pierce: 4, range: 1.4 }, { rate: 3.3, pierce: 6, range: 1.5 }],
  /** Spike strips with Razor Wire: how much harder they cut, and how much they slow what crosses, as a share */
  razorWire: [{ damage: 2, slow: 0.6 }, { damage: 3, slow: 0.68 }, { damage: 4.5, slow: 0.75 }, { damage: 6.5, slow: 0.82 }, { damage: 9, slow: 0.88 }],
  /** Flame vents with Pyromaniac: how much farther they reach, how much hotter they burn, and how much of their rest they need */
  pyromaniac: [{ radius: 1.3, burn: 1.5, rest: 0.8 }, { radius: 1.5, burn: 2.2, rest: 0.65 }, { radius: 1.7, burn: 3.2, rest: 0.55 }, { radius: 1.9, burn: 4.5, rest: 0.45 }, { radius: 2.2, burn: 6, rest: 0.35 }],
  /** Blade traps with Buzzsaw: how much farther they reach and how much harder they cut */
  buzzsaw: [{ reach: 1.3, damage: 1.5 }, { reach: 1.5, damage: 2.2 }, { reach: 1.7, damage: 3.2 }, { reach: 1.9, damage: 4.5 }, { reach: 2.2, damage: 6 }],
  /** Tesla coils with High Voltage: how many more zombies each bolt leaps to, how much harder it hits, and how much longer live cables run */
  highVoltage: [{ leaps: 2, damage: 1.4, cables: 1.5 }, { leaps: 4, damage: 2, cables: 2 }, { leaps: 6, damage: 2.8, cables: 2.5 }, { leaps: 8, damage: 3.8, cables: 3 }, { leaps: 12, damage: 5, cables: 4 }],
  /** Boomboxes with Heavy Bass: how much farther they're heard, and how much bigger and harder they blow */
  heavyBass: [{ reach: 1.25, blast: 1.2, damage: 1.5 }, { reach: 1.5, blast: 1.35, damage: 2.2 }, { reach: 1.75, blast: 1.5, damage: 3.2 }, { reach: 2, blast: 1.65, damage: 4.5 }, { reach: 2.4, blast: 1.85, damage: 6 }],
  /** Mortars with Bombardier: how many shells they lob at once, and how much bigger each blast is */
  bombardier: [{ shells: 2, blast: 1.1 }, { shells: 3, blast: 1.2 }, { shells: 4, blast: 1.25 }, { shells: 5, blast: 1.3 }, { shells: 7, blast: 1.4 }],
} as const;

/**
 * Getting back up with Blood Money: what it costs at first, how much more each round adds, how many times
 * over it costs each time after, and what it rounds to; then the share of health it gives back, the seconds
 * nothing can touch the player, and the blast that throws zombies back, its damage in pistol hits.
 */
export const REVIVE = { base: 3000, perRound: 750, again: 2.5, step: 250, keep: 0.6, guard: 3, radius: 190, damage: 4, push: 950 } as const;

/**
 * Something a perk changes.
 */
export type TPerkEffect = keyof typeof PERK_EFFECTS;

/**
 * One rank of something a perk changes.
 */
type TRankOf<T extends TPerkEffect> = (typeof PERK_EFFECTS)[T][number];

/**
 * How much dearer each rank is than the first, and what prices round to.
 */
const RANK_PRICES = [1, 2.4, 4.4, 7, 11] as const;
const PRICE_STEP = 250;

/**
 * Lists a perk's ranks from what it changes at each, so what a machine says is what it does.
 *
 * @param effect What it changes
 * @param price What its first rank costs
 * @param describe Says what a rank does, given what it changes
 * @returns The ranks
 */
function ranksOf<T extends TPerkEffect>(effect: T, price: number, describe: (change: TRankOf<T>, rank: number) => string): TPerkRank[] {
  return (PERK_EFFECTS[effect] as readonly TRankOf<T>[]).map((change, index) => ({
    description: describe(change, index + 1),
    price: Math.round(price * (RANK_PRICES[index] ?? 1) / PRICE_STEP) * PRICE_STEP,
  }));
}

/**
 * Writes how much more a factor gives, such as `75%` for 1.75.
 *
 * @param factor The factor
 * @returns The share
 */
function more(factor: number): string {
  return percent(factor - 1);
}

/**
 * Every perk.
 */
export const PERKS: Readonly<Record<TPerkId, TPerkSpec>> = {
  quickHands: { id: "quickHands", name: t("Quick Hands"), color: "#4fb3ff", ranks: ranksOf("reload", 1500, reload => t("Reload {share} faster", { share: percent(1 - reload) })) },
  toughSkin: { id: "toughSkin", name: t("Tough Skin"), color: "#e0443a", ranks: ranksOf("health", 2500, health => t("{health} more health", { health: more(health) })) },
  fleetFoot: { id: "fleetFoot", name: t("Fleet Foot"), color: "#8dff6a", ranks: ranksOf("speed", 2000, speed => t("Move {share} faster", { share: more(speed) })) },
  packMule: { id: "packMule", name: t("Pack Mule"), color: "#ffd84a", ranks: ranksOf("slots", 4000, slots => t("Carry {count} guns", { count: slots })) },
  heavyHitter: { id: "heavyHitter", name: t("Heavy Hitter"), color: "#ff8a3d", ranks: ranksOf("heavy", 2000, ({ knockback, damage }) => (damage > 1 ? t("{times} times the knockback, and {damage} more damage", { times: decimal(knockback), damage: more(damage) }) : t("{times} times the knockback", { times: decimal(knockback) }))) },
  bloodthirst: { id: "bloodthirst", name: t("Bloodthirst"), color: "#d6339a", ranks: ranksOf("lifesteal", 3000, health => t("Kills heal you {health} health", { health })) },
  afterburner: { id: "afterburner", name: t("Afterburner"), color: "#a46bff", ranks: ranksOf("afterburner", 2500, (_, rank) => (rank === 1 ? t("Your dash sets zombies alight") : t("Your dash burns wider, hotter and longer"))) },
  kickback: { id: "kickback", name: t("Kickback"), color: "#2ee6c5", ranks: ranksOf("kickback", 2500, (_, rank) => (rank === 1 ? t("Reloading blasts zombies back") : t("Reloading blasts harder and wider"))) },
  secondWind: { id: "secondWind", name: t("Second Wind"), color: "#e8edf2", ranks: ranksOf("secondWind", 3500, ({ keep }) => t("Once a round, survive a killing blow with {share} health", { share: percent(keep) })) },
  footwork: { id: "footwork", name: t("Footwork"), color: "#8fa8ff", ranks: ranksOf("dashes", 3000, dashes => t("Dash {count} times in a row", { count: dashes })) },
  lifeline: { id: "lifeline", name: t("Lifeline"), color: "#ff8fa3", ranks: ranksOf("regen", 2000, ({ cap }, rank) => (rank === 1 ? t("Slowly heal back to {health} health", { health: percent(cap) }) : cap < 1 ? t("Heal faster, back to {health} health", { health: percent(cap) }) : t("Heal faster, back to full health"))) },
  deadeye: { id: "deadeye", name: t("Deadeye"), color: "#c7ff3d", ranks: ranksOf("deadeye", 3500, ({ chance }) => t("{share} more critical hits, and harder ones", { share: percent(chance) })) },
  frenzy: { id: "frenzy", name: t("Frenzy"), color: "#ff5f2e", ranks: ranksOf("frenzy", 3000, ({ most }) => t("Kills speed up your fire, up to {share}", { share: percent(most) })) },
  magnetism: { id: "magnetism", name: t("Magnetism"), color: "#5ad1e8", ranks: ranksOf("magnetism", 1500, ({ ammo }) => t("Pickups fly to you from afar, and ammo gives {share} more", { share: more(ammo) })) },
  tinkerer: { id: "tinkerer", name: t("Tinkerer"), color: "#c2a878", ranks: ranksOf("tinkerer", 2500, ({ price, strength }) => t("Defenses cost {price} less and are {strength} stronger", { price: percent(1 - price), strength: more(strength) })) },
  berserker: { id: "berserker", name: t("Berserker"), color: "#c8425f", ranks: ranksOf("berserker", 2500, ({ damage, heal }) => (damage === 2 ? t("Melee hits twice as hard, and its kills heal {health}", { health: heal }) : t("Melee hits {times} times as hard, and its kills heal {health}", { times: decimal(damage), health: heal }))) },
  luckyCharm: { id: "luckyCharm", name: t("Lucky Charm"), color: "#3fcf78", ranks: ranksOf("luckyCharm", 3000, ({ powerUps, levels }) => (levels === 1 ? t("{share} more power-ups, more coins, and boxed guns come 1 level up", { share: more(powerUps) }) : t("{share} more power-ups, more coins, and boxed guns come {levels} levels up", { share: more(powerUps), levels }))) },
  bloodMoney: { id: "bloodMoney", name: t("Blood Money"), color: "#a9dba0", ranks: ranksOf("revives", 4000, revives => (revives === 1 ? t("Once a run, pay to get back up after you die") : t("Pay to get back up after you die, {count} times a run", { count: revives }))) },
  packLeader: { id: "packLeader", name: t("Pack Leader"), color: "#e3bd8b", ranks: ranksOf("packLeader", 2500, ({ pugs, health, bite }) => t("Up to {count} pugs along, {health} tougher, with a bite {bite} harder", { count: pugs, health: more(health), bite: more(bite) })) },
  overwatch: { id: "overwatch", name: t("Overwatch"), color: "#ffc75a", ranks: ranksOf("overwatch", 2500, ({ rate, pierce }) => t("Turrets fire {share} faster, through {count} more", { share: more(rate), count: pierce })) },
  razorWire: { id: "razorWire", name: t("Razor Wire"), color: "#dfe5ea", ranks: ranksOf("razorWire", 1500, ({ damage }) => (damage === 2 ? t("Spike strips cut twice as deep and slow more") : t("Spike strips cut {times} times as deep and slow more", { times: decimal(damage) }))) },
  pyromaniac: { id: "pyromaniac", name: t("Pyromaniac"), color: "#ff7a2a", ranks: ranksOf("pyromaniac", 2000, ({ radius }) => t("Flame vents reach {share} farther, hotter and more often", { share: more(radius) })) },
  buzzsaw: { id: "buzzsaw", name: t("Buzzsaw"), color: "#ff5a4a", ranks: ranksOf("buzzsaw", 2000, ({ reach, damage }) => t("Blade traps reach {reach} farther and cut {damage} deeper", { reach: more(reach), damage: more(damage) })) },
  highVoltage: { id: "highVoltage", name: t("High Voltage"), color: "#7db8ff", ranks: ranksOf("highVoltage", 2500, ({ leaps }) => t("Tesla bolts leap to {count} more, and live cables run longer", { count: leaps })) },
  heavyBass: { id: "heavyBass", name: t("Heavy Bass"), color: "#ff6bd0", ranks: ranksOf("heavyBass", 2000, ({ reach, damage }) => t("Boomboxes lure from {reach} farther and blow {damage} harder", { reach: more(reach), damage: more(damage) })) },
  bombardier: { id: "bombardier", name: t("Bombardier"), color: "#a8c25a", ranks: ranksOf("bombardier", 3000, ({ shells }) => t("Mortars lob {count} shells at a time", { count: shells })) },
};

/**
 * The perk that makes each kind of defense better.
 */
export const TRAP_PERKS: Readonly<Record<TDefenseId, TTrapPerkId>> = {
  turret: "overwatch",
  spikes: "razorWire",
  vent: "pyromaniac",
  blades: "buzzsaw",
  tesla: "highVoltage",
  boombox: "heavyBass",
  mortar: "bombardier",
};

/**
 * The perk that makes more of whoever comes along, whose machine stands somewhere only for those who have them.
 */
export const PACK_PERK = "packLeader" satisfies TPerkId;

/**
 * The most of them that ever come along with one player.
 */
export const LARGEST_PACK = Math.max(...PERK_EFFECTS.packLeader.map(({ pugs }) => pugs));

/**
 * Gets what a perk changes at a rank.
 *
 * @param effect What it changes
 * @param rank Its rank, 1 or more; past its last, its last
 * @returns The change
 */
export function perkEffect<T extends TPerkEffect>(effect: T, rank: number): TRankOf<T> {
  return atRank<TRankOf<T>>(PERK_EFFECTS[effect], rank);
}
