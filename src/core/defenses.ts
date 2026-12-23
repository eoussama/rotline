import type { TNullable } from "@eoussama/core";
import type { TBox, TVec } from "./vec";

import { distance } from "./vec";



/**
 * Picks what a turret shoots: the nearest it can see.
 *
 * @param from Where it stands
 * @param candidates What's in range, each with where its body is
 * @param sees Whether it has a clear line to one
 * @returns The target, or `null` when it sees none
 */
export function pickTarget<T extends { readonly bodyCenter: TVec }>(from: TVec, candidates: readonly T[], sees: (candidate: T) => boolean): TNullable<T> {
  const nearest = [...candidates].sort((a, b) => distance(a.bodyCenter, from) - distance(b.bodyCenter, from));

  return nearest.find(sees) ?? null;
}

/**
 * Checks whether a spike strip reaches a point: within its length across and its depth down.
 *
 * @param center The strip's middle
 * @param point The point, such as a zombie's feet
 * @param size How long and deep it is
 * @param size.width Its length, across
 * @param size.depth Its depth, down
 * @returns Whether it reaches
 */
export function spikesReach(center: TVec, point: TVec, size: { readonly width: number; readonly depth: number }): boolean {
  return Math.abs(point.x - center.x) <= size.width / 2 && Math.abs(point.y - center.y) <= size.depth / 2;
}

/**
 * Finds the ground a defense takes, centered on where it stands.
 *
 * @param at Where it stands
 * @param size How long and deep it is
 * @param size.width Its length, across
 * @param size.depth Its depth, down
 * @returns Its ground
 */
export function footprint(at: TVec, size: { readonly width: number; readonly depth: number }): TBox {
  return { left: at.x - size.width / 2, top: at.y - size.depth / 2, right: at.x + size.width / 2, bottom: at.y + size.depth / 2 };
}

/**
 * Finds how worn a defense looks: new for its first share of use, then a stage worse for each
 * share after, the worst in its last.
 *
 * @param wear How much use it has left
 * @param most How much it had new
 * @param stages How many worn looks there are
 * @returns The look, 0 for new up to `stages`
 */
export function wornStage(wear: number, most: number, stages: number): number {
  const used = most > 0 ? 1 - Math.max(0, wear) / most : 1;

  return Math.min(stages, Math.max(0, Math.floor(used * (stages + 1))));
}

/**
 * Finds the thickest of a crowd to drop a shell on: the one with the most others within a blast of
 * it, the nearest winning a tie.
 *
 * @param from Where the shells come from
 * @param candidates Those that could be aimed at
 * @param radius How far a blast reaches
 * @returns The one in the thick of it, or `null` with nobody to aim at
 */
export function thickest<T extends { readonly pos: TVec }>(from: TVec, candidates: readonly T[], radius: number): TNullable<T> {
  let best: TNullable<{ readonly item: T; readonly around: number; readonly gap: number }> = null;

  for (const item of candidates) {
    const around = candidates.filter(other => distance(other.pos, item.pos) <= radius).length;
    const gap = distance(item.pos, from);

    if (!best || around > best.around || (around === best.around && gap < best.gap)) {
      best = { item, around, gap };
    }
  }

  return best?.item ?? null;
}
