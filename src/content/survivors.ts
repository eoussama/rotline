import type { TNullable } from "@eoussama/core";
import type { TDefenseId } from "./defenses";
import type { TGunId, TMeleeId } from "./weapons";
import { t } from "../core/words";



/**
 * The survivors a run can be played as.
 */
export type TSurvivorId = "sam" | "lis" | "matt" | "shaun" | "nia" | "boone" | "rook" | "vex";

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
  /** Multiplies what syringes and medkits heal, 1 when left out */
  readonly healing?: number;
  /** Whether fire on the ground never burns them */
  readonly fireproof?: boolean;
  /** Multiplies how long the defenses they set down last, 1 when left out */
  readonly building?: number;
  /** Added to the chance every hit has of being critical */
  readonly crit?: number;
  /** How high they grunt when they're hurt, as a share of the recording's pitch */
  readonly voice: number;
  /** What they start with beyond the pistol and knife: a second gun, another melee weapon, grenades, points and a defense in hand */
  readonly start: { readonly gun?: TGunId; readonly melee?: TMeleeId; readonly grenades?: number; readonly points?: number; readonly defense?: TDefenseId };
}

/**
 * Every survivor, in the order they're shown.
 */
export const SURVIVORS: Readonly<Record<TSurvivorId, TSurvivorSpec>> = {
  sam: { id: "sam", name: "Sam", benefit: t("Starts with 500 points, and a grenade more once they're unlocked"), health: 1, speed: 1, reload: 1, melee: 1, voice: 1, start: { points: 500, grenades: 1 } },
  lis: { id: "lis", name: "Lis", benefit: t("Moves 15% faster, and starts with an SMG"), health: 1, speed: 1.15, reload: 1, melee: 1, voice: 1.16, start: { gun: "smg" } },
  matt: { id: "matt", name: "Matt", benefit: t("40% more health, swings 50% harder, and starts with a bat"), health: 1.4, speed: 1, reload: 1, melee: 1.5, voice: 0.93, start: { melee: "bat" } },
  shaun: { id: "shaun", name: "Shaun", benefit: t("Reloads 30% faster, and starts with a shotgun"), health: 1, speed: 1, reload: 1.3, melee: 1, voice: 0.97, start: { gun: "shotgun" } },
  nia: { id: "nia", name: "Nia", benefit: t("Heals 60% more from every pickup, and starts with a nail gun"), health: 1, speed: 1.05, reload: 1, melee: 1, healing: 1.6, voice: 1.12, start: { gun: "nailGun" } },
  boone: { id: "boone", name: "Boone", benefit: t("Burning ground never hurts them, 20% more health, and starts with an axe"), health: 1.2, speed: 1, reload: 1, melee: 1.2, fireproof: true, voice: 0.9, start: { melee: "axe" } },
  rook: { id: "rook", name: "Rook", benefit: t("Defenses last 60% longer, and starts with a burst rifle and a spike strip"), health: 1.1, speed: 0.97, reload: 1, melee: 1, building: 1.6, voice: 1.03, start: { gun: "burstRifle", defense: "spikes" } },
  vex: { id: "vex", name: "Vex", benefit: t("10% more critical hits, and starts with a spiked guitar"), health: 1, speed: 1.08, reload: 1, melee: 1.2, crit: 0.1, voice: 1.06, start: { melee: "guitar" } },
};

/**
 * Who a player is to the others: who they play as, and which of those they are from 1, or `null` when no one else
 * plays as the same one.
 */
export type TWho = readonly [survivor: TSurvivorId, number: TNullable<number>];

/**
 * What a player goes by: their survivor's name, with a number where several play as the same one.
 *
 * @param survivor Who they play as
 * @param number Which of those they are
 * @returns The name
 */
export function survivorName(survivor: TSurvivorId, number: TNullable<number>): string {
  const { [survivor]: { name } } = SURVIVORS;

  return number === null ? name : `${name} ${number}`;
}
