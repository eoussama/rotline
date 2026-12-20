import type { TBox } from "../src/core/vec";

import { describe, expect, it } from "vitest";

import { blockingAhead, setDownSpots, wearOf, wearStage } from "../src/core/carry";
import { tileAt, tilesBox } from "../src/core/grid";
import { circleTouchesBox } from "../src/core/vec";



describe("setting a carried prop down", () => {
  it("tries straight ahead at arm's length first", () => {
    const [first] = setDownSpots({ x: 100, y: 100 }, { x: 1, y: 0 }, 20);

    expect(first?.x).toBeCloseTo(120);
    expect(first?.y).toBeCloseTo(100);
  });

  it("falls back to farther and closer straight ahead, then to either side, then behind", () => {
    const spots = setDownSpots({ x: 0, y: 0 }, { x: 1, y: 0 }, 20);

    expect(spots[1]).toEqual({ x: 40, y: 0 });
    expect(Math.hypot(spots[2]?.x ?? 0, spots[2]?.y ?? 0)).toBeCloseTo(14);
    expect(spots[3]?.y).toBeGreaterThan(0);
    expect(spots[6]?.y).toBeLessThan(0);
    expect(spots.at(-1)?.x).toBeLessThan(0);
  });
});

describe("wearing a thing down", () => {
  it("takes health off, breaking it at nothing and never going below", () => {
    expect(wearOf(2, 1)).toEqual({ health: 1, broken: false });
    expect(wearOf(1.5, 1)).toEqual({ health: 0.5, broken: false });
    expect(wearOf(0.5, 1)).toEqual({ health: 0, broken: true });
    expect(wearOf(2, 2)).toEqual({ health: 0, broken: true });
  });
});

describe("finding what stands in a walker's way", () => {
  const thing = (left: number, top: number): { base: TBox } => ({ base: { left, top, right: left + 10, bottom: top + 10 } });
  const base = (item: { base: TBox }): TBox => item.base;

  it("finds the nearest thing ahead, within reach", () => {
    const near = thing(14, -5);
    const far = thing(22, -5);

    expect(blockingAhead({ x: 0, y: 0 }, { x: 1, y: 0 }, 16, [far, near], base)).toBe(near);
  });

  it("ignores things behind, off to the side or out of reach", () => {
    expect(blockingAhead({ x: 0, y: 0 }, { x: 1, y: 0 }, 16, [thing(-24, -5)], base)).toBeNull();
    expect(blockingAhead({ x: 0, y: 0 }, { x: 1, y: 0 }, 16, [thing(-5, 10)], base)).toBeNull();
    expect(blockingAhead({ x: 0, y: 0 }, { x: 1, y: 0 }, 16, [thing(30, -5)], base)).toBeNull();
  });

  it("counts a thing the walker stands in as in its way", () => {
    expect(blockingAhead({ x: 5, y: 5 }, { x: 0, y: 1 }, 16, [thing(0, 0)], base)).not.toBeNull();
  });
});

describe("snapping set-down spots to tiles", () => {
  it("reaches the tile past the next, for a player standing right against the next one", () => {
    const grid = { width: 10, height: 10, tileSize: 32, solid: [] };
    const feet = { x: 25 + 32, y: 48 };
    const tiles = setDownSpots(feet, { x: 1, y: 0 }, 22).map(spot => tileAt(grid, spot));
    const clear = tiles.find(tile => !circleTouchesBox(feet, 10, tilesBox(grid, [tile])));

    expect(clear).toEqual({ x: 3, y: 1 });
  });
});

describe("how battered a thing looks", () => {
  it("stays whole until it's hit, then shows the first stage at any damage", () => {
    expect(wearStage(8, 8, 3)).toBe(0);
    expect(wearStage(7.9, 8, 3)).toBe(1);
  });

  it("looks worse for each share of its health lost, the worst just before it breaks", () => {
    expect([6, 5, 4, 3, 2, 1, 0.1].map(health => wearStage(health, 8, 3))).toEqual([1, 2, 2, 2, 3, 3, 3]);
    expect(wearStage(1, 2, 3)).toBe(2);
  });
});
