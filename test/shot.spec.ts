import type { TNullable } from "@eoussama/core";
import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { parseMap } from "../src/core/grid";
import { traceShot } from "../src/core/shot";
import { distance } from "../src/core/vec";



describe("traceShot", () => {
  // A 10-tile corridor of 32-unit tiles, walled all around.
  const { grid } = parseMap([
    "############",
    "#P........S#",
    "############",
  ], 32);
  const start = { x: 48, y: 48 };
  const right = { x: 1, y: 0 };

  /**
   * Builds a target finder for circular targets.
   *
   * @param targets The target centers
   * @param radius The target radius
   * @returns A finder that returns the index of the target at a position
   */
  function circles(targets: readonly TVec[], radius: number) {
    return (position: TVec): TNullable<number> => {
      const index = targets.findIndex(target => distance(target, position) <= radius);

      return index === -1 ? null : index;
    };
  }

  it("flies the full distance through open floor", () => {
    const result = traceShot(grid, start, right, 100, 6, () => null);

    expect(result.position.x).toBeCloseTo(148);
    expect(result.hit).toBeUndefined();
    expect(result.blocked).toBe(false);
  });

  it("stops at the first target on its path, even one thinner than a frame's travel", () => {
    const result = traceShot(grid, start, right, 200, 6, circles([{ x: 150, y: 48 }, { x: 100, y: 48 }], 4));

    expect(result.hit).toBe(1);
    expect(result.position.x).toBeLessThan(110);
  });

  it("is stopped by walls", () => {
    const result = traceShot(grid, start, right, 1000, 6, () => null);

    expect(result.blocked).toBe(true);
    expect(result.position.x).toBeGreaterThanOrEqual(11 * 32);
  });

  it("misses targets beside its path", () => {
    const result = traceShot(grid, start, right, 200, 6, circles([{ x: 100, y: 60 }], 8));

    expect(result.hit).toBeUndefined();
  });
});
