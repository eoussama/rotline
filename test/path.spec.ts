import { describe, expect, it } from "vitest";

import { pathLength, slicePath, tailOf } from "../src/core/path";



describe("paths", () => {
  const corner = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];

  it("measures a line through its bends", () => {
    expect(pathLength(corner)).toBe(20);
    expect(pathLength([{ x: 3, y: 4 }])).toBe(0);
  });

  it("cuts a stretch out of a straight part", () => {
    expect(slicePath(corner, 2, 6)).toEqual([{ x: 2, y: 0 }, { x: 6, y: 0 }]);
  });

  it("keeps the bend in a stretch that runs round a corner", () => {
    expect(slicePath(corner, 5, 15)).toEqual([{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
  });

  it("stops at the line's end", () => {
    expect(slicePath(corner, 15, 40)).toEqual([{ x: 10, y: 5 }, { x: 10, y: 10 }]);
    expect(slicePath(corner, 25, 40).length).toBeLessThan(2);
  });

  it("trails back from where something is, through the turns it took", () => {
    const path = [{ x: 0, y: 0 }, { x: 10, y: 0 }];

    expect(tailOf(path, { x: 10, y: 6 }, 9)).toEqual([{ x: 10, y: 6 }, { x: 10, y: 0 }, { x: 7, y: 0 }]);
    expect(tailOf(path, { x: 10, y: 6 }, 4)).toEqual([{ x: 10, y: 6 }, { x: 10, y: 2 }]);
  });
});
