/**
 * Every perk a machine sells. Each lasts the rest of the run.
 */
export type TPerkId = "quickHands" | "toughSkin" | "fleetFoot" | "packMule" | "heavyHitter" | "bloodthirst" | "afterburner" | "kickback" | "secondWind" | "footwork";

/**
 * A perk and what it costs.
 */
export interface TPerkSpec {
  readonly id: TPerkId;
  readonly name: string;
  /** What it does, for the prompt */
  readonly description: string;
  readonly price: number;
  /** Its machine's glow and icon color */
  readonly color: string;
}

/**
 * Every perk.
 */
export const PERKS: Readonly<Record<TPerkId, TPerkSpec>> = {
  quickHands: { id: "quickHands", name: "Quick Hands", description: "Reload 40% faster", price: 1500, color: "#4fb3ff" },
  toughSkin: { id: "toughSkin", name: "Tough Skin", description: "75% more health", price: 2500, color: "#e0443a" },
  fleetFoot: { id: "fleetFoot", name: "Fleet Foot", description: "Move 20% faster", price: 2000, color: "#8dff6a" },
  packMule: { id: "packMule", name: "Pack Mule", description: "Carry a third gun", price: 4000, color: "#ffd84a" },
  heavyHitter: { id: "heavyHitter", name: "Heavy Hitter", description: "Double knockback", price: 2000, color: "#ff8a3d" },
  bloodthirst: { id: "bloodthirst", name: "Bloodthirst", description: "Kills heal you", price: 3000, color: "#d6339a" },
  afterburner: { id: "afterburner", name: "Afterburner", description: "Your dash sets zombies alight", price: 2500, color: "#a46bff" },
  kickback: { id: "kickback", name: "Kickback", description: "Reloading blasts zombies back", price: 2500, color: "#2ee6c5" },
  secondWind: { id: "secondWind", name: "Second Wind", description: "Once a round, survive a killing blow", price: 3500, color: "#e8edf2" },
  footwork: { id: "footwork", name: "Footwork", description: "Dash three times in a row", price: 3000, color: "#8fa8ff" },
};

/**
 * How much each perk changes.
 */
export const PERK_EFFECTS = {
  /** Multiplies reload times with Quick Hands */
  reload: 0.6,
  /** Multiplies the player's most health with Tough Skin */
  health: 1.75,
  /** Multiplies the player's speed with Fleet Foot */
  speed: 1.2,
  knockback: 2,
  /** Health each kill gives back with Bloodthirst */
  lifesteal: 3,
  /** How near a dash passes to set zombies alight with Afterburner, and how they burn */
  afterburner: { radius: 28, burn: { seconds: 3, perSecond: 2 } },
  /** The blast a reload sets off with Kickback: how far it reaches, its damage in pistol hits, and how hard it shoves */
  kickback: { radius: 80, damage: 2, push: 600 },
  /**
   * What a killing blow leaves with Second Wind: the share of health, the seconds nothing can
   * touch the player, and the blast that throws zombies back
   */
  secondWind: { keep: 0.35, guard: 2, radius: 110, damage: 2, push: 700 },
  /** The most dashes ready at once with Footwork, each spent one coming back in turn */
  dashes: 3,
} as const;
