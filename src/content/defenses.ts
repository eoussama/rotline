import type { TBurn } from "../core/burn";



/**
 * Every defense a supply crate sells: it comes into the player's hands to set down where they like,
 * and works on its own, wearing down with what it deals, until it breaks.
 */
export type TDefenseId = "turret" | "spikes" | "vent" | "blades";

/**
 * A defense: what it's called and does, what it costs and when its crate opens, its color, and
 * how long it lasts.
 */
export interface TDefenseSpec {
  readonly id: TDefenseId;
  readonly name: string;
  readonly description: string;
  readonly price: number;
  /** Score needed this run before its crate opens */
  readonly scoreGate: number;
  /** Its crate's glow and emblem color */
  readonly color: string;
  /** How much use it has in it before it breaks: shots for a turret, bursts for a vent, and for spikes and blades, seconds of shredding a zombie, so a crowd wears them faster */
  readonly wear: number;
}

/**
 * Every defense.
 */
export const DEFENSES: Readonly<Record<TDefenseId, TDefenseSpec>> = {
  turret: { id: "turret", name: "Sentry turret", description: "Shoots the zombies it sees", price: 2000, scoreGate: 1500, color: "#ffc75a", wear: 180 },
  spikes: { id: "spikes", name: "Spike strip", description: "Shreds and slows what crosses it", price: 700, scoreGate: 400, color: "#c9ced3", wear: 90 },
  vent: { id: "vent", name: "Flame vent", description: "Bursts into flame when stepped on", price: 1400, scoreGate: 1000, color: "#ff7a2a", wear: 16 },
  blades: { id: "blades", name: "Blade trap", description: "Spinning blades shred all around", price: 1800, scoreGate: 1500, color: "#e0443a", wear: 80 },
};

/**
 * How each defense works. Damage is in pistol hits at round 1, and grows with the rounds' zombie
 * health, so a defense set down late keeps up.
 */
export const DEFENSE_RULES = {
  turret: { range: 230, interval: 0.16, damage: 0.7, speed: 760, life: 0.4, knockback: 60 },
  spikes: { width: 52, depth: 14, damage: 1.6, slow: { seconds: 0.4, slow: 0.45 } },
  vent: { trigger: 22, radius: 50, cooldown: 2.4, burn: { seconds: 3, perSecond: 1.4 } satisfies TBurn },
  blades: { radius: 30, damage: 3, push: 240 },
  /** Seconds between a spike strip's or blades' bites on each zombie in reach */
  tick: 0.35,
} as const;
