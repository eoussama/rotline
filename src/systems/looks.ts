import type { TNullable } from "@eoussama/core";
import type { TPose } from "../art/skin";
import type { TEliteKind } from "../content/elites";
import type { TGunId, TMeleeId } from "../content/weapons";
import type { TZombieKind } from "../content/zombies";
import type { TDriverAsks, TMotion } from "../core/driving";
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
  /** How far along it is with digging itself out of the ground, from 0 to 1, when it's out */
  readonly dug: number;
  /** The move it's winding up for, which the ground warns of: which way, how long is left, and how fast it goes */
  readonly winds: TNullable<{ readonly move: TPowerMove; readonly angle: number; readonly left: number; readonly pace: number }>;
  /** A boss's health, as a share of all it had, or `null` for others, whose health nobody is shown */
  readonly health: TNullable<number>;
}

/**
 * What someone looks like at one moment, whoever they are.
 */
export interface TSeen {
  readonly at: TVec;
  readonly facing: number;
  readonly pose: TPose;
}

/**
 * What one of a player's animals looks like at one moment.
 */
export interface TPetLook extends TSeen {
  /** Which of their pack it is, from 0 */
  readonly slot: number;
  /** Whether it's out of sight in what carries it, such as the boat */
  readonly inside: boolean;
  /** How much it has left, from 0 to 1 */
  readonly health: number;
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
  /** Whether a rival set them on fire */
  readonly burning: boolean;
  /** Whether they fired a moment ago, which gives away where they are in a match */
  readonly loud: boolean;
  /** Whether they're up, down with so many seconds left, or out until the next round */
  readonly standing: "up" | "down" | "out";
  /** Whether they're out and only wait for someone to stand to be back */
  readonly due: boolean;
  readonly bleed: number;
  /** How far along a teammate is helping them up, from 0 to 1 */
  readonly helped: number;
  /** The animals that came along with them, but for those gone from where they fell */
  readonly pets: readonly TPetLook[];
}

/**
 * What a car on the go looks like at one moment, but for what everyone's told of it besides.
 */
export interface TRideLook {
  /** Its map object */
  readonly id: number;
  readonly motion: TMotion;
  /** What its driver last asked of it, for its sound and the marks it leaves */
  readonly asked: TDriverAsks;
}

/**
 * The car a player is in after an order of theirs, and at its wheel, exactly how it moves.
 */
export interface TCarCore {
  /** Its map object */
  readonly car: number;
  /** How it moves by their hand, or `null` for one who only rides along */
  readonly motion: TNullable<TMotion>;
}

/**
 * How a player is after an order of theirs, exactly, for their own device to be put right by.
 */
export interface TPlayerCore {
  readonly at: TVec;
  readonly health: number;
  readonly sinceDamage: number;
}

/**
 * How much a player has left of what their own orders use up.
 */
export interface TPlayerSpent {
  /** Which of the loadouts they've had it counts for, as one with other guns counts other things */
  readonly rev: number;
  /** How much of each thing, in the order `countsOf` lists them */
  readonly counts: readonly number[];
}
