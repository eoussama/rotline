import type { TVec } from "./vec";



/**
 * Cuts a stretch out of a line drawn through points: from one distance along it to another, keeping
 * every bend in between, so a stretch that runs round a corner turns with it rather than cutting
 * across.
 *
 * @param points The line's points, in order
 * @param from Where the stretch starts, as a distance along the line from its first point
 * @param to Where it ends
 * @returns The stretch's points, in order; fewer than two when it's empty or past the line's end
 */
export function slicePath(points: readonly TVec[], from: number, to: number): TVec[] {
  const sliced: TVec[] = [];
  let walked = 0;

  for (let index = 1; index < points.length && walked < to; index++) {
    const start = points[index - 1];
    const end = points[index];

    if (!start || !end) {
      continue;
    }

    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const at = (distance: number): TVec => {
      const share = length > 0 ? (distance - walked) / length : 0;

      return { x: start.x + (end.x - start.x) * share, y: start.y + (end.y - start.y) * share };
    };

    if (walked + length > from) {
      if (sliced.length === 0) {
        sliced.push(at(Math.max(from, walked)));
      }

      sliced.push(walked + length > to ? at(to) : end);
    }

    walked += length;
  }

  return sliced;
}

/**
 * The tail behind something that flew along a path: back from where it is now, through each turn
 * it took, up to a length.
 *
 * @param path Where it started, then each point it turned at, in order
 * @param position Where it is now
 * @param length How long the tail is at most
 * @returns The tail's points, from where it is now back
 */
export function tailOf(path: readonly TVec[], position: TVec, length: number): TVec[] {
  return slicePath([position, ...path.toReversed()], 0, length);
}

/**
 * How long a line drawn through points is.
 *
 * @param points The line's points, in order
 * @returns Its length
 */
export function pathLength(points: readonly TVec[]): number {
  let length = 0;

  for (let index = 1; index < points.length; index++) {
    const start = points[index - 1];
    const end = points[index];

    if (start && end) {
      length += Math.hypot(end.x - start.x, end.y - start.y);
    }
  }

  return length;
}
