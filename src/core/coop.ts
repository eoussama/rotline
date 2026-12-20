import type { TVec } from "./vec";

import { distance } from "./vec";



/**
 * Finds who strayed past the leash on their turn: a standing player now farther than the leash
 * from another standing player, by a step of their own that took them farther away. The downed
 * and the out hold no one back.
 *
 * @param before Where each stood before their turn
 * @param after Where each stands now
 * @param standing Whether each is standing
 * @param leash The farthest apart standing players may be
 * @returns Whether each strayed, by place
 */
export function strayed(before: readonly TVec[], after: readonly TVec[], standing: readonly boolean[], leash: number): boolean[] {
  return after.map((at, index) => standing[index] === true && after.some((other, at2) => {
    const was = before[index];
    const then = before[at2];

    return at2 !== index && standing[at2] === true && was !== undefined && then !== undefined && distance(at, other) > leash && distance(at, then) > distance(was, then);
  }));
}

/**
 * Finds the middle of a group: where the camera looks to keep players playing together in view.
 *
 * @param points Where each stands
 * @returns The middle, or the origin for none
 */
export function middleOf(points: readonly TVec[]): TVec {
  if (points.length === 0) {
    return { x: 0, y: 0 };
  }

  return { x: points.reduce((sum, at) => sum + at.x, 0) / points.length, y: points.reduce((sum, at) => sum + at.y, 0) / points.length };
}

/**
 * Gets how much of the camera's zoom to keep for players a distance apart: all of it up close,
 * less the farther apart, down to the least.
 *
 * @param apart How far apart the farthest two stand
 * @param zoom From how far apart it starts zooming out, over how far it zooms all the way, and the least share kept
 * @param zoom.from The distance it starts zooming out at
 * @param zoom.span The distance over which it zooms all the way out
 * @param zoom.least The least share of the zoom kept
 * @returns The share of the zoom kept
 */
export function spreadZoom(apart: number, zoom: { readonly from: number; readonly span: number; readonly least: number }): number {
  return Math.max(zoom.least, 1 - Math.max(0, apart - zoom.from) / zoom.span);
}
