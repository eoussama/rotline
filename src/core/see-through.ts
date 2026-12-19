import type { TBox } from "./vec";



/**
 * Something drawn in the world: where its image covers, and how far forward it's drawn.
 */
export interface TDrawn {
  readonly box: TBox;
  readonly depth: number;
}

/**
 * Measures how much of one box another covers.
 *
 * @param cover The box on top
 * @param under The box underneath
 * @returns The share of the box underneath that's covered, from 0 to 1
 */
export function coverage(cover: TBox, under: TBox): number {
  const width = Math.min(cover.right, under.right) - Math.max(cover.left, under.left);
  const height = Math.min(cover.bottom, under.bottom) - Math.max(cover.top, under.top);
  const area = (under.right - under.left) * (under.bottom - under.top);

  return width > 0 && height > 0 && area > 0 ? (width * height) / area : 0;
}

/**
 * Checks whether one thing hides another: it's drawn in front, and covers enough of it. A prop
 * over just the feet doesn't count.
 *
 * @param front What may be in the way
 * @param behind What may be hidden
 * @param least The share of it that must be covered
 * @returns Whether it's hidden
 */
export function hides(front: TDrawn, behind: TDrawn, least: number): boolean {
  return front.depth > behind.depth && coverage(front.box, behind.box) >= least;
}

/**
 * Moves a value toward a target by at most a step, without passing it.
 *
 * @param current The value now
 * @param target Where it's heading
 * @param step The most it moves
 * @returns The new value
 */
export function fadeToward(current: number, target: number, step: number): number {
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}

/**
 * Finds how far down a box can be seen before something drawn in front starts hiding it, such as
 * a container's roof over the far end of a gap: the highest top of the covers across it below
 * its own top, or its own bottom with none.
 *
 * @param covers What tall props hide behind them
 * @param box The box
 * @returns How far down it shows
 */
export function shownDownTo(covers: readonly TBox[], box: TBox): number {
  return covers.reduce((lowest, cover) => (cover.left < box.right && box.left < cover.right && cover.top > box.top && cover.top < lowest ? cover.top : lowest), box.bottom);
}
