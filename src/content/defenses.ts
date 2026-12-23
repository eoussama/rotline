import type { TBurn } from "../core/burn";
import { t } from "../core/words";



/**
 * Every defense a supply crate sells: it comes into the player's hands to set down where they like,
 * and works on its own, wearing down with what it deals and with the blows it takes, until it breaks.
 */
export type TDefenseId = "turret" | "spikes" | "vent" | "blades" | "tesla" | "boombox" | "mortar";

/**
 * A defense: what it's called and does, what it costs and when its crate opens, its color, and
 * how long it lasts.
 */
export interface TDefenseSpec {
  readonly id: TDefenseId;
  readonly name: string;
  readonly description: string;
  /** What the run's first one costs: each one bought makes the next dearer, by {@link defensePrice} */
  readonly price: number;
  /** Score needed this run before its crate opens */
  readonly scoreGate: number;
  /** Its crate's glow and emblem color */
  readonly color: string;
  /** How much use it has in it before it breaks: shots for a turret or a mortar, bursts for a vent, bolts for a tesla coil, seconds of playing for a boombox, and for spikes and blades, seconds of shredding a zombie, so a crowd wears them faster */
  readonly wear: number;
  /** How many of a walker's blows would break it new */
  readonly toughness: number;
  /** Whether it lies flat on the ground: zombies walk over it, and only a charge or a blast harms it */
  readonly flat: boolean;
}

/**
 * Every defense.
 */
export const DEFENSES: Readonly<Record<TDefenseId, TDefenseSpec>> = {
  turret: { id: "turret", name: t("Sentry turret"), description: t("Shoots the zombies it sees"), price: 2000, scoreGate: 1500, color: "#ffc75a", wear: 180, toughness: 50, flat: false },
  spikes: { id: "spikes", name: t("Spike strip"), description: t("Shreds and slows what crosses it"), price: 700, scoreGate: 400, color: "#c9ced3", wear: 90, toughness: 30, flat: true },
  vent: { id: "vent", name: t("Flame vent"), description: t("Bursts into flame when stepped on"), price: 1400, scoreGate: 1000, color: "#ff7a2a", wear: 16, toughness: 24, flat: true },
  blades: { id: "blades", name: t("Blade trap"), description: t("Spinning blades shred all around"), price: 1800, scoreGate: 1500, color: "#e0443a", wear: 80, toughness: 60, flat: false },
  tesla: { id: "tesla", name: t("Tesla coil"), description: t("Arcs from zombie to zombie and stuns them"), price: 2600, scoreGate: 4000, color: "#7db8ff", wear: 60, toughness: 45, flat: false },
  boombox: { id: "boombox", name: t("Boombox"), description: t("Lures zombies in, then blows up"), price: 1200, scoreGate: 2500, color: "#ff6bd0", wear: 14, toughness: 40, flat: false },
  mortar: { id: "mortar", name: t("Mortar"), description: t("Shells the thickest of the crowd from afar"), price: 3200, scoreGate: 6000, color: "#a8c25a", wear: 30, toughness: 50, flat: false },
};

/**
 * How much dearer each defense of a kind is than the one bought before it, and what prices round to.
 * Its kills pay for a turret, so without this a row of them would pay for the next for ever.
 */
const PRICE_GROWTH = 1.4;
const PRICE_STEP = 50;

/**
 * Gets what a defense costs, dearer with every one of its kind bought this run.
 *
 * @param id Which
 * @param bought How many of its kind were bought already
 * @param discount Multiplies it, such as with a perk
 * @returns The price, in points
 */
export function defensePrice(id: TDefenseId, bought: number, discount = 1): number {
  return Math.round(DEFENSES[id].price * discount * PRICE_GROWTH ** bought / PRICE_STEP) * PRICE_STEP;
}

/**
 * How each defense works. Damage is in pistol hits at round 1, and grows with the rounds' zombie
 * health, so a defense set down late keeps up.
 */
export const DEFENSE_RULES = {
  turret: { range: 230, interval: 0.16, damage: 0.7, speed: 760, life: 0.4, knockback: 60 },
  spikes: { width: 52, depth: 14, damage: 1.6, slow: { seconds: 0.4, slow: 0.45 } },
  vent: { trigger: 22, radius: 50, cooldown: 2.4, burn: { seconds: 3, perSecond: 1.4 } satisfies TBurn },
  blades: { radius: 30, damage: 3, push: 240 },
  /** A coil's bolt: how far the first zombie can be, how many more it leaps to and how far apart, and the seconds it stuns those it hits */
  tesla: { range: 130, interval: 1.15, damage: 2.4, leaps: 3, reach: 90, stun: 0.6 },
  /** How far a boombox is heard, how often it thumps, and the blast it goes out with */
  boombox: { reach: 280, beat: 0.42, blast: { radius: 95, damage: 16 } },
  /** A mortar's shells: how near and far they land, how long they fly, and what each does */
  mortar: { near: 90, range: 460, interval: 3.4, flight: 0.95, spread: 46, blast: { radius: 58, damage: 6.5 } },
  /** Seconds between a spike strip's or blades' bites on each zombie in reach */
  tick: 0.35,
} as const;
