import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";

import { distance } from "./vec";



/**
 * A pool on the ground that burns whoever stands in it: acid a bloater left, or fire an ember did.
 */
export interface TPool {
  readonly kind: "acid" | "fire";
  readonly position: TVec;
  readonly radius: number;
  /** Seconds before it dries up or goes out */
  readonly life: number;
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
  return pools.map(pool => ({ ...pool, life: pool.life - seconds })).filter(pool => pool.life > 0);
}

/**
 * Finds the pool a position stands in.
 *
 * @param pools The pools
 * @param position The position
 * @returns The pool, or `null` on dry ground
 */
export function poolAt(pools: readonly TPool[], position: TVec): TNullable<TPool> {
  return pools.find(pool => distance(pool.position, position) <= pool.radius) ?? null;
}
