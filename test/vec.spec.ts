import { describe, expect, it } from "vitest";

import { clampLength, distance, inBox, nearestTo, normalize } from "../src/core/vec";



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

describe("nearestTo", () => {
  const spots = [{ name: "near", at: { x: 10, y: 0 } }, { name: "nearer", at: { x: 4, y: 3 } }, { name: "far", at: { x: 90, y: 0 } }];

  it("finds the closest item in range, measured from where it is", () => {
    expect(nearestTo(spots, spot => spot.at, { x: 0, y: 0 }, 40)).toEqual({ item: spots[1], distance: 5 });
  });

  it("finds none out of range", () => {
    expect(nearestTo(spots, spot => spot.at, { x: 0, y: 200 }, 40)).toBeNull();
  });
});

describe("inBox", () => {
  const box = { left: 0, top: 0, right: 10, bottom: 5 };

  it("finds points inside a box, edges included", () => {
    expect(inBox({ x: 5, y: 2 }, box)).toBe(true);
    expect(inBox({ x: 10, y: 5 }, box)).toBe(true);
  });

  it("leaves points outside out", () => {
    expect(inBox({ x: 11, y: 2 }, box)).toBe(false);
    expect(inBox({ x: 5, y: -1 }, box)).toBe(false);
  });
});
