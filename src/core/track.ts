import type { TVec } from "./vec";

import { toGround } from "./slant";
import { between, distance, dot, length, normalize, sub, ZERO } from "./vec";



/**
 * A way through the world from one point to the next, and how far along it each is, over the ground: what runs up and
 * down the screen is longer than it's drawn.
 */
export interface TTrack {
  readonly points: readonly TVec[];
  readonly marks: readonly number[];
}

/**
 * Measures a way through some points.
 *
 * @param points The points, in order
 * @returns The way
 */
export function trackThrough(points: readonly TVec[]): TTrack {
  let along = 0;

  return {
    points,
    marks: points.map((point, index) => {
      along += length(toGround(sub(point, points[index - 1] ?? point)));

      return along;
    }),
  };
}

/**
 * Finds how far along a way a point is, by the nearest of it, and how far off it.
 *
 * @param track The way
 * @param at The point
 * @param from The stretch of it to look at, by the points it goes from
 * @param to And to
 * @returns How far along it is, over the ground, and how far off, as it's drawn
 */
export function alongTrack(track: TTrack, at: TVec, from = 0, to = track.points.length - 1): { readonly along: number; readonly off: number } {
  const { points, marks } = track;
  let along = marks[from] ?? 0;
  let off = Infinity;

  for (let index = from; index < to; index++) {
    const { [index]: start = ZERO, [index + 1]: end = start } = points;
    const { [index]: mark = 0, [index + 1]: next = mark } = marks;
    const whole = sub(end, start);
    const share = Math.max(0, Math.min(1, dot(sub(at, start), whole) / Math.max(1, dot(whole, whole))));
    const gap = distance(at, between(start, end, share));

    if (gap <= off) {
      along = mark + (next - mark) * share;
      off = gap;
    }
  }

  return { along, off };
}

/**
 * Finds the point some way along a way.
 *
 * @param track The way
 * @param along How far
 * @returns The point, which way it goes on from there over the ground, and the last of its points passed by then
 */
export function onTrack(track: TTrack, along: number): { readonly at: TVec; readonly way: TVec; readonly passed: number } {
  const { points, marks } = track;
  const passed = Math.max(0, Math.min(points.length - 2, marks.findLastIndex(mark => mark <= along)));
  const start = points[passed] ?? ZERO;
  const end = points[passed + 1] ?? start;
  const [from = 0, to = from] = marks.slice(passed, passed + 2);
  const share = to > from ? Math.max(0, Math.min(1, (along - from) / (to - from))) : 0;

  return { at: between(start, end, share), way: normalize(toGround(sub(end, start))), passed };
}
