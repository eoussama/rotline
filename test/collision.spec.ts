import { describe, expect, it } from "vitest";

import { hitsWall, keepAway, resolveCircle } from "../src/core/collision";
import { parseMap } from "../src/core/grid";



describe("resolveCircle", () => {
  // Floor at columns 1–3 of row 1; walls everywhere else. Tiles are 32 units.
  const { grid } = parseMap(["#####", "#P.S#", "#####"], 32);

  it("leaves a circle in open floor where it is", () => {
    expect(resolveCircle(grid, { x: 80, y: 48 }, 10)).toEqual({ x: 80, y: 48 });
  });

  it("pushes a circle out of the wall it overlaps", () => {
    const resolved = resolveCircle(grid, { x: 80, y: 36 }, 10);

    expect(resolved.x).toBeCloseTo(80);
    expect(resolved.y).toBeCloseTo(42);
  });

  it("pushes a circle out of a corner on both axes", () => {
    const resolved = resolveCircle(grid, { x: 36, y: 36 }, 10);

    expect(resolved.x).toBeGreaterThanOrEqual(42 - 1e-9);
    expect(resolved.y).toBeGreaterThanOrEqual(42 - 1e-9);
  });

  it("pushes a circle out of a blocking box as well, such as a stand's base", () => {
    const base = { left: 70, top: 32, right: 90, bottom: 40 };

    expect(resolveCircle(grid, { x: 80, y: 46 }, 10, [base])).toEqual({ x: 80, y: 50 });
    expect(resolveCircle(grid, { x: 80, y: 46 }, 10, [])).toEqual({ x: 80, y: 46 });
  });
});

describe("hitsWall", () => {
  const { grid } = parseMap(["#####", "#P.S#", "#####"], 32);

  it("checks the tile under a point", () => {
    expect(hitsWall(grid, { x: 80, y: 48 })).toBe(false);
    expect(hitsWall(grid, { x: 80, y: 10 })).toBe(true);
    expect(hitsWall(grid, { x: -5, y: 48 })).toBe(true);
  });
});

describe("keepAway", () => {
  it("leaves a position that is far enough alone", () => {
    expect(keepAway({ x: 50, y: 0 }, { x: 0, y: 0 }, 20)).toEqual({ x: 50, y: 0 });
  });

  it("pushes a position straight out to the minimum distance", () => {
    const pushed = keepAway({ x: 6, y: 8 }, { x: 0, y: 0 }, 20);

    expect(pushed.x).toBeCloseTo(12);
    expect(pushed.y).toBeCloseTo(16);
  });

  it("picks a direction when the position sits exactly on the point", () => {
    expect(keepAway({ x: 3, y: 3 }, { x: 3, y: 3 }, 20)).toEqual({ x: 23, y: 3 });
  });
});
