import type { TTileRect } from "../src/core/props";

import { describe, expect, it } from "vitest";

import { Ways } from "../src/core/ways";



// Three cells in a row, six tiles a side, and one below the middle one.
const CELLS = [{ x: 2, y: 5 }, { x: 3, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 6 }];

/**
 * A box by its corners, from the top left of the first cell, in tiles.
 *
 * @param left Its left edge
 * @param top Its top edge
 * @param right Its right edge
 * @param bottom Its bottom edge
 * @returns The box
 */
function box(left: number, top: number, right: number, bottom: number): TTileRect {
  return { left: 12 + left, top: 30 + top, right: 12 + right, bottom: 30 + bottom };
}

describe("the ways about a crossing", () => {
  it("stay open past what leaves room enough, and not past what doesn't", () => {
    const ways = new Ways(CELLS, [], 2.5);

    expect(ways.leftOpen([])).toBe(true);
    expect(ways.leftOpen([box(6, 0, 9, 3.5)])).toBe(true);
    expect(ways.leftOpen([box(0, 0, 3, 3.5)])).toBe(true);
    expect(ways.leftOpen([box(6, 0, 9, 3.7)])).toBe(false);
    // A little less makes no difference, as where a wall sticks out of its tiles.
    expect(ways.leftOpen([box(6, 0, 9, 3.6)])).toBe(true);
    // From above and below at once.
    expect(ways.leftOpen([box(0, 0, 3, 2), box(3, 4, 6, 6)])).toBe(false);
  });

  it("count what already stands there", () => {
    const [free, narrowed] = [[], [box(0, 0, 3, 2)]].map(solid => new Ways(CELLS, solid, 2.5));

    expect(free!.leftOpen([box(3, 4, 6, 6)])).toBe(true);
    expect(narrowed!.leftOpen([box(3, 4, 6, 6)])).toBe(false);
  });

  it("aren't closed any more by what stands where there was none", () => {
    const ways = new Ways(CELLS, [box(2, 0, 4, 6)], 1);

    expect(ways.leftOpen([box(2, 1, 4, 5)])).toBe(true);
  });

  it("must still lead out past every side of a cell they led to", () => {
    // It takes up the whole far end of the road, and cuts nothing else off.
    expect(new Ways(CELLS, [], 1).leftOpen([box(17, 0, 18, 6)])).toBe(false);
    expect(new Ways(CELLS, [], 1).leftOpen([box(17, 0, 18, 5)])).toBe(true);
  });

  it("are narrower for whoever is on foot", () => {
    const put = [box(2, 0, 4, 4.5)];

    expect(new Ways(CELLS, [], 1).leftOpen(put)).toBe(true);
    expect(new Ways(CELLS, [], 2.5).leftOpen(put)).toBe(false);
  });

  it("lead off the cells through a gap in the walls beside them, where that's said", () => {
    // Three tiles wide, above the first cell.
    const gap = [1, 2, 3].flatMap(x => [1, 2, 3].map(up => ({ x: 12 + x, y: 30 - up })));
    const before = box(0, 0.5, 3, 2.5);

    expect(new Ways(CELLS, [], 2.5).leftOpen([before])).toBe(true);
    expect(new Ways(CELLS, [], 2.5, gap).leftOpen([before])).toBe(false);
    expect(new Ways(CELLS, [], 2.5, gap).leftOpen([box(6, 0.5, 9, 2.5)])).toBe(true);
    // Something stands in it already.
    expect(new Ways(CELLS, [box(1, -2, 2, -1)], 2.5, gap).leftOpen([before])).toBe(true);
  });
});
