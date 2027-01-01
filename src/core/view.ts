import type { TNullable } from "@eoussama/core";
import type { TBox, TVec } from "./vec";

import { add, inBox, scale, sub } from "./vec";



/**
 * A screen's or a view's size, in any unit.
 */
export interface TViewSize {
  readonly width: number;
  readonly height: number;
}

/**
 * Finds how much to scale the world for a screen of any shape to show at least a given part of it.
 * The screen's long side is matched to the part's long side, so a screen held upright shows the same
 * part turned on its side, everything in it the same size.
 *
 * @param screen The screen's size
 * @param shown The size of the part of the world to show at least
 * @returns The scale, in screen units per world unit
 */
export function viewScale(screen: TViewSize, shown: TViewSize): number {
  return Math.min(longSide(screen) / longSide(shown), shortSide(screen) / shortSide(shown));
}

/**
 * Gets a view's short side: its height held sideways, its width held upright.
 *
 * @param view The view's size
 * @returns The length
 */
export function shortSide(view: TViewSize): number {
  return Math.min(view.width, view.height);
}

/**
 * Whether a view is upright, as on a phone held that way: at least as tall as it's wide, which is
 * when stylesheets take a screen for a portrait one too.
 *
 * @param view The view's size
 * @returns Whether it's upright
 */
export function isUpright(view: TViewSize): boolean {
  return view.height >= view.width;
}

/**
 * Gets a view's long side.
 *
 * @param view The view's size
 * @returns The length
 */
export function longSide(view: TViewSize): number {
  return Math.max(view.width, view.height);
}

/**
 * Lays a view over the world with something in its middle.
 *
 * @param at What's in its middle
 * @param view How much of the world it shows
 * @returns What it shows
 */
export function viewAround(at: TVec, view: TViewSize): TBox {
  const { width, height } = view;

  return { left: at.x - width / 2, top: at.y - height / 2, right: at.x + width / 2, bottom: at.y + height / 2 };
}

/**
 * A thing out in the world as marked on the screen: where its mark goes, and which way the thing itself
 * lies from there, or `null` when the mark is right on it.
 */
export interface TMark {
  readonly at: TVec;
  readonly turn: TNullable<number>;
}

/**
 * Finds where to mark something on the screen: on it when it's in sight, or at the edge of the room given
 * the way it lies.
 *
 * @param room The room marks have
 * @param thing Where the thing is, on the same scale as the room
 * @returns Its mark
 */
export function markIn(room: TBox, thing: TVec): TMark {
  if (inBox(thing, room)) {
    return { at: thing, turn: null };
  }

  const middle = { x: (room.left + room.right) / 2, y: (room.top + room.bottom) / 2 };
  const way = sub(thing, middle);
  // How far along the way there the room ends, sideways or up and down, whichever comes first.
  const share = Math.min((room.right - middle.x) / Math.abs(way.x), (room.bottom - middle.y) / Math.abs(way.y));

  return { at: add(middle, scale(way, share)), turn: Math.atan2(way.y, way.x) };
}
