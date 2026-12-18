import type { TVec } from "./vec";

import { distance } from "./vec";



/**
 * A pool of acid on the ground, left by a bloater, that burns whoever stands in it.
 */
export interface TAcidPool {
  readonly position: TVec;
  readonly radius: number;
  /** Seconds before it dries up */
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
 * Ages acid pools, dropping those that dried up.
 *
 * @param pools The pools
 * @param seconds The time passed
 * @returns The pools left
 */
export function agePools(pools: readonly TAcidPool[], seconds: number): TAcidPool[] {
  return pools.map(pool => ({ ...pool, life: pool.life - seconds })).filter(pool => pool.life > 0);
}

/**
 * Checks whether a position stands in any acid.
 *
 * @param pools The pools
 * @param position The position
 * @returns Whether it does
 */
export function inAcid(pools: readonly TAcidPool[], position: TVec): boolean {
  return pools.some(pool => distance(pool.position, position) <= pool.radius);
}
