import { describe, expect, it } from "vitest";

import { heavesBetween, OUT, riseOf } from "../src/core/digging";



describe("digging out of the ground", () => {
  it("starts all the way down, ends all the way up, and never jumps", () => {
    const steps = Array.from({ length: 201 }, (_, index) => riseOf(index / 200));

    expect(steps[0]).toBe(0);
    expect(steps.at(-1)).toBe(1);

    for (const [index, rise] of steps.entries()) {
      const before = steps[index - 1] ?? 0;

      expect(rise).toBeGreaterThanOrEqual(0);
      expect(rise).toBeLessThanOrEqual(1);
      expect(Math.abs(rise - before)).toBeLessThan(0.05);
    }
  });

  it("comes up in heaves, slumping a little between them", () => {
    const steps = Array.from({ length: 101 }, (_, index) => riseOf(index / 100));
    const slumps = steps.filter((rise, index) => rise < (steps[index - 1] ?? 0)).length;

    expect(slumps).toBeGreaterThan(5);
    expect(slumps).toBeLessThan(30);
  });

  it("tells each heave once, however long the frames are, and as it's out", () => {
    const told = (frame: number): number[] => {
      const heaves: number[] = [];

      for (let share = 0; share < 1; share += frame) {
        heaves.push(...heavesBetween(share, Math.min(1, share + frame)));
      }

      return heaves;
    };

    expect(told(1 / 60)).toEqual([0, 1, 2, OUT]);
    expect(told(0.3)).toEqual([0, 1, 2, OUT]);
    expect(told(1)).toEqual([0, 1, 2, OUT]);
    expect(heavesBetween(1, 1)).toEqual([]);
    expect(heavesBetween(0.5, 0.5)).toEqual([]);
    expect(heavesBetween(0, 0.82).at(-1)).toBe(2);
  });
});
