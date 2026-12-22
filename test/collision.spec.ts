import { describe, expect, it } from "vitest";

import { hitsWall, keepAway, resolveCircle, slideCircle } from "../src/core/collision";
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

describe("slideCircle", () => {
  // A room of floor, 5 by 3 tiles of 32 units, with walls one tile thick and more floor past them.
  const { grid } = parseMap(["...........", ".#########.", ".##P...S##.", ".##.....##.", ".##.....##.", ".#########.", "..........."], 32);
  const room = { left: 96, top: 64, right: 256, bottom: 160 };

  it("moves a circle freely over open floor", () => {
    const moved = slideCircle(grid, { x: 120, y: 100 }, { x: 180, y: 120 }, 10);

    expect(moved.x).toBeCloseTo(180);
    expect(moved.y).toBeCloseTo(120);
  });

  it("slides along a wall it's moved into", () => {
    const moved = slideCircle(grid, { x: 120, y: 80 }, { x: 160, y: 40 }, 10);

    expect(Math.abs(moved.x - 160)).toBeLessThan(4);
    expect(moved.y).toBeCloseTo(74);
  });

  it("never ends inside a wall or past it, however hard it's thrown, from anywhere in the room", () => {
    for (const from of [{ x: 246, y: 150 }, { x: 106, y: 74 }, { x: 246, y: 74 }, { x: 180, y: 150 }]) {
      for (let turn = 0; turn < 64; turn++) {
        for (const far of [8, 16, 24, 48]) {
          const angle = (turn / 64) * Math.PI * 2;
          const { x, y } = slideCircle(grid, from, { x: from.x + Math.cos(angle) * far, y: from.y + Math.sin(angle) * far }, 10);

          expect(x).toBeGreaterThanOrEqual(room.left + 10 - 1e-6);
          expect(x).toBeLessThanOrEqual(room.right - 10 + 1e-6);
          expect(y).toBeGreaterThanOrEqual(room.top + 10 - 1e-6);
          expect(y).toBeLessThanOrEqual(room.bottom - 10 + 1e-6);
        }
      }
    }
  });

  it("stops at a box in its way, such as a stand's base", () => {
    const base = { left: 170, top: 64, right: 190, bottom: 160 };

    expect(slideCircle(grid, { x: 150, y: 110 }, { x: 198, y: 110 }, 10, [base]).x).toBeCloseTo(160);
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
