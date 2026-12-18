import { describe, expect, it } from "vitest";

import { clampLength, distance, normalize } from "../src/core/vec";



describe("vec", () => {
  it("measures the distance between two points", () => {
    expect(distance({ x: 1, y: 1 }, { x: 4, y: 5 })).toBe(5);
    expect(distance({ x: 2, y: 2 }, { x: 2, y: 2 })).toBe(0);
  });

  it("normalizes to length 1, keeping zero as zero", () => {
    expect(normalize({ x: 0, y: -3 })).toEqual({ x: 0, y: -1 });
    expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it("clamps a vector's length", () => {
    expect(clampLength({ x: 6, y: 8 }, 5)).toEqual({ x: 3, y: 4 });
    expect(clampLength({ x: 1, y: 0 }, 5)).toEqual({ x: 1, y: 0 });
  });
});
