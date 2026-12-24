import type { TNullable } from "@eoussama/core";
import type { TPose } from "../art/skin";
import type { TEliteKind } from "../content/elites";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";
import type { TDash } from "../core/dash";
import type { TPowerMove } from "../core/powers";
import type { TVec } from "../core/vec";



/**
 * What a zombie looks like at one moment.
 */
export interface TBodyLook {
  readonly id: number;
  readonly kind: TZombieKind;
  readonly at: TVec;
  /** The way it faces, as an angle */
  readonly facing: number;
  readonly pose: TPose;
  readonly elite: TNullable<TEliteKind>;
  /** What it glows with, if it's no elite */
  readonly glow: TNullable<"rage" | "chill">;
  readonly burning: boolean;
  /** How high it's leaping */
  readonly hop: number;
  /** How much of it shows as it comes out of the ground, from 0 to 1 */
  readonly shown: number;
  /** The move it's winding up for, which the ground warns of: which way, how long is left, and how fast it goes */
  readonly winds: TNullable<{ readonly move: TPowerMove; readonly angle: number; readonly left: number; readonly pace: number }>;
  /** A boss's health, as a share of all it had, or `null` for others, whose health nobody is shown */
  readonly health: TNullable<number>;
}

/**
 * What a player's animal looks like at one moment.
 */
export interface TPetLook {
  readonly at: TVec;
  readonly facing: number;
  readonly pose: TPose;
}

/**
 * What a player looks like at one moment.
 */
export interface TPlayerLook {
  readonly seat: number;
  readonly at: TVec;
  readonly facing: number;
  readonly pose: TPose;
  /** Their health, as a share of the most they can have */
  readonly health: number;
  readonly gun: TGunId;
  readonly level: number;
  readonly evolved: boolean;
  readonly melee: TMeleeId;
  readonly sawing: boolean;
  readonly carrying: boolean;
  /** Whether nothing can touch them right now, which shows */
  readonly guarded: boolean;
  /** Whether they're up, down with so many seconds left, or out until the next round */
  readonly standing: "up" | "down" | "out";
  readonly bleed: number;
  /** How far along a teammate is helping them up, from 0 to 1 */
  readonly helped: number;
  readonly pet: TNullable<TPetLook>;
}

/**
 * What a player's next step depends on, exactly, so their own device can take it at once and have it come out
 * the same as the host's.
 */
export interface TPlayerCore {
  readonly at: TVec;
  readonly push: TVec;
  readonly dash: TDash;
  readonly guard: number;
  readonly reel: number;
  readonly grip: number;
  readonly health: number;
  readonly sinceDamage: number;
}

/**
 * How much a player has left of what their own orders use up.
 */
export interface TPlayerSpent {
  /** Which of their guns is out */
  readonly active: number;
  /** Each gun's rounds, in it and to spare, and the seconds left of a reload */
  readonly guns: readonly { readonly magazine: number; readonly reserve: number; readonly reloading: number }[];
  readonly grenades: number;
  readonly mines: number;
  /** How charged their ability is, from 0 to 1 */
  readonly charge: number;
}
