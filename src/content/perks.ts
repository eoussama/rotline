import type { TNullable } from "@eoussama/core";



/**
 * Every perk a machine sells. Each lasts the rest of the run.
 */
export type TPerkId = "quickHands" | "toughSkin" | "fleetFoot" | "packMule" | "heavyHitter" | "bloodthirst" | "afterburner" | "kickback" | "secondWind" | "footwork" | "lifeline";

/**
 * A perk and what it costs, and its second rank, bought at the same machine once the first is
 * owned: what it does then, and what it costs.
 */
export interface TPerkSpec {
  readonly id: TPerkId;
  readonly name: string;
  /** What it does, for the prompt */
  readonly description: string;
  readonly price: number;
  /** Its second rank, or `null` for a perk with only one */
  readonly rankTwo: TNullable<{ readonly description: string; readonly price: number }>;
  /** Its machine's glow and icon color */
  readonly color: string;
}

/**
 * Every perk.
 */
export const PERKS: Readonly<Record<TPerkId, TPerkSpec>> = {
  quickHands: { id: "quickHands", name: "Quick Hands", description: "Reload 40% faster", price: 1500, rankTwo: { description: "Reload 55% faster", price: 4000 }, color: "#4fb3ff" },
  toughSkin: { id: "toughSkin", name: "Tough Skin", description: "75% more health", price: 2500, rankTwo: { description: "150% more health", price: 6000 }, color: "#e0443a" },
  fleetFoot: { id: "fleetFoot", name: "Fleet Foot", description: "Move 20% faster", price: 2000, rankTwo: { description: "Move 30% faster", price: 5000 }, color: "#8dff6a" },
  packMule: { id: "packMule", name: "Pack Mule", description: "Carry a third gun", price: 4000, rankTwo: null, color: "#ffd84a" },
  heavyHitter: { id: "heavyHitter", name: "Heavy Hitter", description: "Double knockback", price: 2000, rankTwo: { description: "Triple knockback", price: 4500 }, color: "#ff8a3d" },
  bloodthirst: { id: "bloodthirst", name: "Bloodthirst", description: "Kills heal you", price: 3000, rankTwo: { description: "Kills heal you twice as much", price: 7000 }, color: "#d6339a" },
  afterburner: { id: "afterburner", name: "Afterburner", description: "Your dash sets zombies alight", price: 2500, rankTwo: { description: "Your dash burns wider, hotter and longer", price: 6000 }, color: "#a46bff" },
  kickback: { id: "kickback", name: "Kickback", description: "Reloading blasts zombies back", price: 2500, rankTwo: { description: "Reloading blasts harder and wider", price: 6000 }, color: "#2ee6c5" },
  secondWind: { id: "secondWind", name: "Second Wind", description: "Once a round, survive a killing blow", price: 3500, rankTwo: { description: "Get back up with more health, guarded longer", price: 8000 }, color: "#e8edf2" },
  footwork: { id: "footwork", name: "Footwork", description: "Dash three times in a row", price: 3000, rankTwo: { description: "Dash four times in a row", price: 7000 }, color: "#8fa8ff" },
  lifeline: { id: "lifeline", name: "Lifeline", description: "Slowly heal back to 40% health", price: 2000, rankTwo: { description: "Heal faster, back to 70% health", price: 5000 }, color: "#ff8fa3" },
};

/**
 * How much each perk changes, at its first rank and its second.
 */
export const PERK_EFFECTS = {
  /** Multiplies reload times with Quick Hands */
  reload: [0.6, 0.45],
  /** Multiplies the player's most health with Tough Skin */
  health: [1.75, 2.5],
  /** Multiplies the player's speed with Fleet Foot */
  speed: [1.2, 1.3],
  knockback: [2, 3],
  /** Health each kill gives back with Bloodthirst */
  lifesteal: [3, 6],
  /** How near a dash passes to set zombies alight with Afterburner, and how they burn */
  afterburner: [{ radius: 28, burn: { seconds: 3, perSecond: 2 } }, { radius: 38, burn: { seconds: 4, perSecond: 4 } }],
  /** The blast a reload sets off with Kickback: how far it reaches, its damage in pistol hits, and how hard it shoves */
  kickback: [{ radius: 80, damage: 2, push: 600 }, { radius: 110, damage: 4, push: 750 }],
  /**
   * What a killing blow leaves with Second Wind: the share of health, the seconds nothing can
   * touch the player, and the blast that throws zombies back
   */
  secondWind: [{ keep: 0.35, guard: 2, radius: 110, damage: 2, push: 700 }, { keep: 0.6, guard: 3, radius: 150, damage: 4, push: 850 }],
  /** The most dashes ready at once with Footwork, each spent one coming back in turn */
  dashes: [3, 4],
  /**
   * How health comes back with Lifeline: after this many seconds unhurt, this share of the most
   * health a second, while under its cap, and back up to it
   */
  regen: [{ delay: 5, rate: 0.03, cap: 0.4 }, { delay: 3.5, rate: 0.05, cap: 0.7 }],
} as const;

/**
 * Something a perk changes.
 */
export type TPerkEffect = keyof typeof PERK_EFFECTS;

/**
 * Gets what a perk changes at a rank.
 *
 * @param effect What it changes
 * @param rank Its rank, 1 or more; past its last, its last
 * @returns The change
 */
export function perkEffect<T extends TPerkEffect>(effect: T, rank: number): (typeof PERK_EFFECTS)[T][number] {
  const ranks: readonly (typeof PERK_EFFECTS)[T][number][] = PERK_EFFECTS[effect];

  return ranks[Math.min(Math.max(rank, 1), ranks.length) - 1] ?? ranks[0]!;
}
