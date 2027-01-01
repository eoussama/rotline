import type { TVec } from "./vec";

import { toGround } from "./slant";
import { between, closest, distance, length, normalize, sub, ZERO } from "./vec";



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
 * Finds how far along a way a point is, by the nearest of it.
 *
 * @param track The way
 * @param at The point
 * @param from The stretch of it to look at, by the points it goes from
 * @param to And to
 * @returns How far
 */
export function alongTrack(track: TTrack, at: TVec, from = 0, to = track.points.length - 1): number {
  const { points, marks } = track;

  const spots = points.slice(from, to).map((start, step) => {
    const index = from + step;
    const end = points[index + 1] ?? start;
    const whole = sub(end, start);
    const share = Math.max(0, Math.min(1, ((at.x - start.x) * whole.x + (at.y - start.y) * whole.y) / Math.max(1, whole.x ** 2 + whole.y ** 2)));
    const mark = marks[index] ?? 0;

    return { spot: between(start, end, share), along: mark + ((marks[index + 1] ?? mark) - mark) * share };
  });

  return closest(spots, ({ spot }) => distance(at, spot), Infinity)?.item.along ?? marks[from] ?? 0;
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
