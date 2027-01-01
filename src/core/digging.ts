/**
 * How something digs itself out of the ground: in heaves, each from one share of the way through to another, and how
 * much of it is up by then. In between it hangs there and slumps a little, as it gets a hold for the next.
 */
const HEAVES = [
  { from: 0, to: 0.24, up: 0.34 },
  { from: 0.37, to: 0.6, up: 0.66 },
  { from: 0.73, to: 1, up: 1 },
] as const;
const SLUMP = 0.035;

/**
 * How far along each heave starts, and when it's out.
 */
const STARTS = [...HEAVES.map(({ from }) => from), 1];

/**
 * How many heaves it takes, which also stands for the moment after the last one, as it's out.
 */
export const OUT = HEAVES.length;

/**
 * Works out how much of something digging itself out of the ground is up.
 *
 * @param share How far along it is, from 0 to 1
 * @returns The share of its height, from 0 to 1
 */
export function riseOf(share: number): number {
  let level = 0;
  let since = 0;

  for (const { from, to, up } of HEAVES) {
    if (share < from) {
      return level - SLUMP * Math.sin(((share - since) / (from - since)) * Math.PI);
    }

    if (share < to) {
      // Hard at first, and slowing as it runs out of reach.
      return level + (up - level) * (1 - (1 - (share - from) / (to - from)) ** 3);
    }

    level = up;
    since = to;
  }

  return 1;
}

/**
 * Lists the heaves that start between two moments.
 *
 * @param before How far along it was, from 0 to 1
 * @param after How far along it is now
 * @returns Which of them, from 0, and {@link OUT} as it's out
 */
export function heavesBetween(before: number, after: number): readonly number[] {
  return STARTS.flatMap((from, heave) => ((heave === OUT ? before < 1 && after >= 1 : before <= from && from < after) ? [heave] : []));
}
