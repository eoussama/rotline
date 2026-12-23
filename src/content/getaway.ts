/**
 * A part the boat needs before its engine starts.
 */
export type TPartId = "fuel" | "battery" | "propeller";

/**
 * A part: what the prompts call it, how it's called out, and its color in the HUD, as CSS.
 */
export interface TPartSpec {
  readonly id: TPartId;
  readonly name: string;
  readonly title: string;
  readonly color: string;
}

/**
 * Every part, in the order the HUD lists them.
 */
export const PARTS: Readonly<Record<TPartId, TPartSpec>> = {
  fuel: { id: "fuel", name: "fuel can", title: "Fuel can", color: "#e0563a" },
  battery: { id: "battery", name: "battery", title: "Battery", color: "#e8b923" },
  propeller: { id: "propeller", name: "propeller", title: "Propeller", color: "#d99a4e" },
};

/**
 * Every part's id, in the order the HUD lists them.
 */
export const PART_IDS = Object.keys(PARTS) as readonly TPartId[];

/**
 * How getting away by boat goes.
 */
export const GETAWAY = {
  /** How long the engine takes to warm up once it's started, in seconds, and how near the boat the player must stay for it to go on, in tiles */
  warmSeconds: 75,
  hold: 12,
  /** How far through that something big turns up, from 0 to 1 */
  bossAt: 0.45,
  /** How long the breaks between rounds last while it warms up, in seconds: a breath, no more */
  breakSeconds: 2,
  /** How near a part the player must be to pick it up, and how near the boat's hull to use the boat, in world units */
  reach: 40,
  boatReach: 66,
  /** Getting away: how long the boat takes to clear the harbor, in seconds, how fast it goes in the end, in world units a second, and how far it bears off the shore, as a share of the way it goes */
  sail: { seconds: 5, speed: 150, bear: 0.24 },
  /** The points getting away pays */
  bonus: 5000,
} as const;
