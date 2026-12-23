import type { TFrontStep } from "../../src/core/props";



/**
 * The smallest steps in a building's front worth telling apart, in map art pixels: how far back one
 * stands, how wide it is at an end of the front, and how wide between two walls, where a body has to
 * fit.
 */
const LEAST = { back: 16, end: 12, between: 60 } as const;

/**
 * How far apart two columns' fronts may be and still be one wall, in map art pixels.
 */
const EVEN = 5;

/**
 * A stretch of a front, by its columns, and how far back it stands.
 */
interface TStretch {
  readonly from: number;
  readonly to: number;
  readonly back: number;
}

/**
 * Joins stretches side by side that stand as far back.
 *
 * @param stretches The stretches, left to right
 * @returns The joined ones
 */
function joined(stretches: readonly TStretch[]): TStretch[] {
  return stretches.reduce<TStretch[]>((all, stretch) => {
    const last = all.at(-1);

    return last?.back === stretch.back ? [...all.slice(0, -1), { ...last, to: stretch.to }] : [...all, stretch];
  }, []);
}

/**
 * Finds where a building's front stands back from its frontmost wall, from how low its picture
 * reaches in each column, so the ground drawn before those parts is open. A step too small to tell,
 * or too narrow for a body, is left to the wall beside it that stands out farther.
 *
 * @param lowest The lowest row the picture fills in each column of its base, left to right
 * @param front The row its frontmost wall stands on
 * @param depth How deep its base is, in rows
 * @returns Its steps, in shares of its base's width and depth
 */
export function frontSteps(lowest: readonly number[], front: number, depth: number): TFrontStep[] {
  const stretches: TStretch[] = [];

  for (const [column, row] of lowest.entries()) {
    const back = Math.max(0, front - row);
    const last = stretches.at(-1);

    if (last && Math.abs(last.back - back) <= EVEN) {
      // The wall is wherever it stands out the most.
      stretches[stretches.length - 1] = { from: last.from, to: column + 1, back: Math.min(last.back, back) };
    }
    else {
      stretches.push({ from: column, to: column + 1, back });
    }
  }

  let found = joined(stretches.map(stretch => (stretch.back < LEAST.back ? { ...stretch, back: 0 } : stretch)));

  for (;;) {
    const index = found.findIndex(({ from, to, back }, at) => {
      const beside = [found[at - 1], found[at + 1]].filter(other => other !== undefined);
      const ending = beside.length < 2;

      // Only what stands farther back than all beside it is a step; the rest are walls that stand out.
      return back > 0 && beside.length > 0 && beside.every(other => other.back < back) && to - from < (ending ? LEAST.end : LEAST.between);
    });

    if (index < 0) {
      break;
    }

    const back = Math.max(...[found[index - 1], found[index + 1]].map(other => other?.back ?? 0));

    found = joined(found.map((stretch, at) => (at === index ? { ...stretch, back } : stretch)));
  }

  const share = (value: number, whole: number): number => Math.round((value / whole) * 1000) / 1000;

  return found.filter(({ back }) => back > 0).map(({ from, to, back }) => ({ from: share(from, lowest.length), to: share(to, lowest.length), back: share(back, depth) }));
}
