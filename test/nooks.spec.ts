import type { TTileRect } from "../src/core/props";
import type { TNookGround } from "../src/world/nooks";

import { describe, expect, it } from "vitest";

import { leavesNook } from "../src/world/nooks";



/**
 * A box by its corners, in tiles.
 *
 * @param left Its left edge
 * @param top Its top edge
 * @param right Its right edge
 * @param bottom Its bottom edge
 * @returns The box
 */
function box(left: number, top: number, right: number, bottom: number): TTileRect {
  return { left, top, right, bottom };
}

// Open ground below a long wall.
const BELOW_WALL: TNookGround = { props: [box(0, 5, 40, 6)], cars: [], isOpen: ({ y }) => y > 5 };

describe("a nook by something put down", () => {
  it("is a slot along a wall wide enough for the player and too narrow for zombies", () => {
    expect(leavesNook([box(16, 6.65, 20, 8.6)], BELOW_WALL)).toBe(true);
  });

  it("isn't one where nobody fits, where zombies do too, or where they reach in from its ends", () => {
    expect(leavesNook([box(16, 6.12, 20, 8.1)], BELOW_WALL)).toBe(false);
    expect(leavesNook([box(16, 7.8, 20, 9.7)], BELOW_WALL)).toBe(false);
    expect(leavesNook([box(16, 6.65, 17.2, 8.6)], BELOW_WALL)).toBe(false);
  });

  it("is ground shut in all round, which it's one side of", () => {
    const yard: TNookGround = { ...BELOW_WALL, props: [...BELOW_WALL.props, box(14, 6, 15, 9), box(15, 8, 18, 9)] };

    expect(leavesNook([box(17, 6.1, 19, 8.1)], yard)).toBe(true);
    // One tile over, there's a way in.
    expect(leavesNook([box(19.2, 6.1, 21, 8.1)], yard)).toBe(false);
  });

  it("counts a thin wall, and cars as they stand, but not what's smaller than a tile", () => {
    const slot = [box(16, 8.2, 20, 10.1)];
    const open: TNookGround = { props: [], cars: [], isOpen: () => true };

    expect(leavesNook(slot, open)).toBe(false);
    expect(leavesNook(slot, { ...open, props: [box(14, 7.4, 16, 7.55), box(16, 7.4, 18, 7.55), box(18, 7.4, 20, 7.55), box(15, 6, 21, 7.4)] })).toBe(true);
    expect(leavesNook(slot, { ...open, cars: [box(16, 5.6, 20, 6.6), box(16, 6.6, 20, 7.55)] })).toBe(true);
    expect(leavesNook(slot, { ...open, props: [box(17.5, 7.2, 17.9, 7.5)] })).toBe(false);
  });
});
