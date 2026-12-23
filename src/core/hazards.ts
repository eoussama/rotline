import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";

import { distance } from "./vec";



/**
 * What can lie on the ground: acid and fire, which burn whoever stands in them, glue, which holds
 * them back, and frost, which chills them.
 */
export type TPoolKind = "acid" | "fire" | "glue" | "frost";

/**
 * A pool on the ground: acid a bloater left, fire an ember did, or what a barrel spilled.
 */
export interface TPool {
  readonly kind: TPoolKind;
  readonly position: TVec;
  readonly radius: number;
  /** Seconds before it dries up or goes out */
  readonly life: number;
  /** Whether zombies feel it too, as they do whatever isn't their own */
  readonly wild: boolean;
  /** Seconds it has lain there, for one that was spilled rather than there all along */
  readonly age?: number;
}

/**
 * A cloud of smoke hanging over the ground.
 */
export interface TSmoke {
  readonly position: TVec;
  readonly radius: number;
}

/**
 * How smoke chokes: the seconds a breath lasts in it, and how many times as fast it comes back out
 * of it.
 */
export interface TSmokeRules {
  readonly breath: number;
  readonly recovers: number;
}

/**
 * Gets the damage a blast does at a distance: full at its center, fading to nothing at its edge.
 *
 * @param gap How far from the blast's center
 * @param radius How far the blast reaches
 * @param damage The damage at its center
 * @returns The damage
 */
export function blastDamage(gap: number, radius: number, damage: number): number {
  return gap >= radius ? 0 : damage * (1 - gap / radius);
}

/**
 * Ages pools, dropping those that dried up or went out.
 *
 * @param pools The pools
 * @param seconds The time passed
 * @returns The pools left
 */
export function agePools(pools: readonly TPool[], seconds: number): TPool[] {
  return pools.map(pool => ({ ...pool, life: pool.life - seconds, age: (pool.age ?? 0) + seconds })).filter(pool => pool.life > 0);
}

/**
 * Finds the pool a position stands in, or the cloud of smoke.
 *
 * @param pools The pools
 * @param position The position
 * @returns The pool, or `null` on dry ground
 */
export function poolAt<T extends Pick<TPool, "position" | "radius">>(pools: readonly T[], position: TVec): TNullable<T> {
  return pools.find(pool => distance(pool.position, position) <= pool.radius) ?? null;
}

/**
 * Holds a breath in smoke, or gets it back outside.
 *
 * @param breath The seconds of breath left
 * @param inSmoke Whether they stand in smoke
 * @param seconds The time passed
 * @param rules How smoke chokes
 * @returns The seconds of breath left now, 0 once they're choking
 */
export function breathe(breath: number, inSmoke: boolean, seconds: number, rules: TSmokeRules): number {
  return inSmoke ? Math.max(0, breath - seconds) : Math.min(rules.breath, breath + seconds * rules.recovers);
}
