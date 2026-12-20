import type { TNullable } from "@eoussama/core";
import type { TVec } from "./vec";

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
