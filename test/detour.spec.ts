import type { TBox, TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { findDetour } from "../src/core/detour";
import { circleTouchesBox, distance } from "../src/core/vec";



const RADIUS = 9;

/**
 * Checks whether a walker fits at a point, clear of some boxes.
 *
 * @param boxes The boxes
 * @returns The check
 */
function clearOf(boxes: readonly TBox[]): (at: TVec) => boolean {
  return at => boxes.every(box => !circleTouchesBox(at, RADIUS, box));
}

describe("findDetour", () => {
  const from = { x: 0, y: 0 };
  // A bench lying across the way east.
  const bench: TBox = { left: 10, top: -30, right: 18, bottom: 14 };
  const past = (at: TVec): boolean => at.x >= 40;

  it("heads straight on with nothing in the way", () => {
    expect(findDetour(from, 8, 120, () => true, past)).toEqual([{ x: 40, y: 0 }]);
  });

  it("goes round what's in the way, by its nearer end, and never through it", () => {
    const open = clearOf([bench]);
    const way = findDetour(from, 8, 120, open, past);

    expect(way).not.toBeNull();
    expect(past(way!.at(-1)!)).toBe(true);
    expect(way!.some(turn => turn.y > bench.bottom)).toBe(true);

    // Every step between turns is clear too.
    let at: TVec = from;

    for (const turn of way!) {
      const steps = Math.ceil(distance(at, turn));

      for (let step = 1; step <= steps; step++) {
        const between = { x: at.x + (turn.x - at.x) * step / steps, y: at.y + (turn.y - at.y) * step / steps };

        // A diagonal between two clear cells shaves no more than a hair off a corner.
        expect(circleTouchesBox(between, RADIUS - 1.5, bench)).toBe(false);
      }

      at = turn;
    }
  });

  it("gives up when it's shut in, or the way out is past its reach", () => {
    const walls: TBox[] = [{ left: -60, top: -40, right: 60, bottom: -30 }, { left: -60, top: 30, right: 60, bottom: 40 }, { left: -60, top: -40, right: -50, bottom: 40 }, { left: 50, top: -40, right: 60, bottom: 40 }];

    expect(findDetour(from, 8, 200, clearOf(walls), at => at.x >= 80)).toBeNull();
    expect(findDetour(from, 8, 24, () => true, past)).toBeNull();
  });

  it("finds a tight gap over finer cells that coarse ones step over", () => {
    // A wall with a gap barely wider than the walker, off the coarse cells' line.
    const wall: TBox[] = [{ left: 20, top: -200, right: 26, bottom: -8 }, { left: 20, top: 12, right: 26, bottom: 200 }];

    expect(findDetour(from, 8, 60, clearOf(wall), past)).toBeNull();
    expect(findDetour(from, 2, 60, clearOf(wall), past)).not.toBeNull();
  });
});
