import type { TGunId, TMeleeId } from "./weapons";



/**
 * The survivors a run can be played as.
 */
export type TSurvivorId = "sam" | "lis" | "matt" | "shaun";

/**
 * A survivor: their name, what sets them apart, how that changes them, and what they start with.
 */
export interface TSurvivorSpec {
  readonly id: TSurvivorId;
  readonly name: string;
  /** What sets them apart, for the screen they're picked on */
  readonly benefit: string;
  /** Multiplies their most health */
  readonly health: number;
  /** Multiplies their walking speed */
  readonly speed: number;
  /** Multiplies how fast they reload */
  readonly reload: number;
  /** Multiplies their melee damage */
  readonly melee: number;
  /** What they start with beyond the pistol and knife: a second gun, another melee weapon, grenades and points */
  readonly start: { readonly gun?: TGunId; readonly melee?: TMeleeId; readonly grenades?: number; readonly points?: number };
}

/**
 * Every survivor, in the order they're shown.
 */
export const SURVIVORS: Readonly<Record<TSurvivorId, TSurvivorSpec>> = {
  sam: { id: "sam", name: "Sam", benefit: "Starts with 500 points and an extra grenade", health: 1, speed: 1, reload: 1, melee: 1, start: { points: 500, grenades: 1 } },
  lis: { id: "lis", name: "Lis", benefit: "Moves 15% faster, and starts with an SMG", health: 1, speed: 1.15, reload: 1, melee: 1, start: { gun: "smg" } },
  matt: { id: "matt", name: "Matt", benefit: "40% more health, swings 50% harder, and starts with a bat", health: 1.4, speed: 1, reload: 1, melee: 1.5, start: { melee: "bat" } },
  shaun: { id: "shaun", name: "Shaun", benefit: "Reloads 30% faster, and starts with a shotgun", health: 1, speed: 1, reload: 1.3, melee: 1, start: { gun: "shotgun" } },
};
