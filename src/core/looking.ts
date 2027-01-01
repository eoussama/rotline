import type { TNullable } from "@eoussama/core";
import type { TBox, TVec } from "./vec";
import type { TViewSize } from "./view";

import { closestInBox, distance, scale, sub } from "./vec";



/**
 * What a finger or the mouse moving over the town does to the view of it.
 */
export interface TDrag {
  /** How far the view moves over the town, the other way from the finger, which holds the spot under it */
  readonly by: TVec;
  /** How much larger it's drawn, 1 for as large as it was */
  readonly closer: number;
}

/**
 * How near each other two fingers can count as being, so a pinch right shut doesn't blow the view up, in pixels.
 */
const PINCH_LEAST = 24;

/**
 * Works out what a finger moving does. With another down the two carry the view between them, and spread or pinch it.
 *
 * @param from Where it was
 * @param to Where it is now
 * @param other Where another one is down, or `null` with none
 * @returns What it does
 */
export function dragView(from: TVec, to: TVec, other: TNullable<TVec>): TDrag {
  const by = sub(from, to);

  return other
    ? { by: scale(by, 0.5), closer: Math.max(PINCH_LEAST, distance(to, other)) / Math.max(PINCH_LEAST, distance(from, other)) }
    : { by, closer: 1 };
}

/**
 * Keeps what's looked at where the view shows nothing past the edges, or in the middle where it's larger than what there is.
 *
 * @param at The middle of the view
 * @param view How much of the town it shows
 * @param edges What there is of the town
 * @returns The nearest middle to it that does
 */
export function lookWithin(at: TVec, view: TViewSize, edges: TBox): TVec {
  const across = Math.min(view.width, edges.right - edges.left) / 2;
  const down = Math.min(view.height, edges.bottom - edges.top) / 2;

  return closestInBox(at, { left: edges.left + across, right: edges.right - across, top: edges.top + down, bottom: edges.bottom - down });
}
