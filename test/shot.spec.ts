import type { TNullable } from "@eoussama/core";
import type { TVec } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { parseMap } from "../src/core/grid";
import { seededRandom } from "../src/core/random";
import { spreadShot, stepTrigger, traceShot } from "../src/core/shot";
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

describe("spreadShot", () => {
  const right = { x: 1, y: 0 };

  it("fires one direction per pellet, each a unit vector", () => {
    const pellets = spreadShot(right, 6, 0.3, seededRandom(1));

    expect(pellets).toHaveLength(6);

    for (const pellet of pellets) {
      expect(Math.hypot(pellet.x, pellet.y)).toBeCloseTo(1);
    }
  });

  it("keeps every pellet within the spread, plus a little jitter", () => {
    for (const pellet of spreadShot(right, 6, 0.3, seededRandom(2))) {
      expect(Math.abs(Math.atan2(pellet.y, pellet.x))).toBeLessThanOrEqual(0.3 + 0.3 / 6 + 1e-9);
    }
  });

  it("fans several pellets out across the spread", () => {
    const angles = spreadShot(right, 5, 0.4, () => 0.5).map(pellet => Math.atan2(pellet.y, pellet.x));

    expect(angles[0]).toBeCloseTo(-0.4);
    expect(angles[4]).toBeCloseTo(0.4);
  });

  it("aims a single pellet straight with no spread", () => {
    const [pellet] = spreadShot(right, 1, 0, seededRandom(3));

    expect(pellet?.x).toBeCloseTo(1);
  });
});

describe("stepTrigger", () => {
  /**
   * Holds the trigger for a number of equal frames.
   *
   * @param frames How many frames
   * @param interval Seconds between shots
   * @param seconds Each frame's length
   * @returns How many shots went off
   */
  function holdFor(frames: number, interval: number, seconds: number): number {
    let cooldown = 0;
    let shots = 0;

    for (let frame = 0; frame < frames; frame++) {
      cooldown = stepTrigger(cooldown, true, interval, seconds, () => {
        shots++;

        return true;
      });
    }

    return shots;
  }

  it("fires at the gun's rate on average, even between frame lengths", () => {
    // One second at 60 fps: 0.051 s between shots is about 19.6 shots, not the 15 of every fourth frame.
    expect(holdFor(60, 0.051, 1 / 60)).toBeGreaterThanOrEqual(19);
    expect(holdFor(60, 0.064, 1 / 60)).toBe(16);
  });

  it("is ready at once after the trigger is released", () => {
    expect(stepTrigger(0.3, false, 0.5, 0.1, () => true)).toBeCloseTo(0.2);
    expect(stepTrigger(-0.2, false, 0.5, 0.1, () => true)).toBe(0);
  });

  it("stays ready when a shot can't go off", () => {
    expect(stepTrigger(0, true, 0.5, 0.1, () => false)).toBe(0);
  });
});
