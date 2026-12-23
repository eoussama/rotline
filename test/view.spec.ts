import type { TViewSize } from "../src/core/view";

import { describe, expect, it } from "vitest";

import { isUpright, markIn, shortSide, viewScale } from "../src/core/view";



const SHOWN = { width: 960, height: 540 };

/**
 * Turns a screen a quarter turn.
 *
 * @param screen The screen
 * @returns The screen, turned
 */
function turned(screen: TViewSize): TViewSize {
  return { width: screen.height, height: screen.width };
}

describe("viewScale", () => {
  it("fits the part shown to a screen of its own shape", () => {
    expect(viewScale({ width: 1920, height: 1080 }, SHOWN)).toBe(2);
  });

  it("shows more, never less, on wider and squarer screens", () => {
    for (const screen of [{ width: 844, height: 390 }, { width: 1024, height: 768 }, { width: 600, height: 600 }, { width: 1920, height: 540 }]) {
      const scale = viewScale(screen, SHOWN);

      expect(screen.width / scale).toBeGreaterThanOrEqual(SHOWN.width - 1e-9);
      expect(screen.height / scale).toBeGreaterThanOrEqual(SHOWN.height - 1e-9);
    }
  });

  it("scales the world the same however the screen is held", () => {
    for (const screen of [{ width: 844, height: 390 }, { width: 1024, height: 768 }, { width: 1280, height: 360 }]) {
      expect(viewScale(turned(screen), SHOWN)).toBe(viewScale(screen, SHOWN));
    }
  });
});

describe("isUpright", () => {
  it("is when at least as tall as wide", () => {
    expect(isUpright({ width: 390, height: 844 })).toBe(true);
    expect(isUpright({ width: 844, height: 390 })).toBe(false);
    expect(isUpright({ width: 600, height: 600 })).toBe(true);
  });
});

describe("shortSide", () => {
  it("is the height sideways and the width upright", () => {
    expect(shortSide({ width: 844, height: 390 })).toBe(390);
    expect(shortSide({ width: 390, height: 844 })).toBe(390);
  });
});

describe("markIn", () => {
  const room = { left: 100, top: 50, right: 500, bottom: 250 };

  it("marks what's in sight right on it", () => {
    expect(markIn(room, { x: 300, y: 90 })).toEqual({ at: { x: 300, y: 90 }, turn: null });
  });

  it("marks the rest at the room's edge, pointing the way it lies", () => {
    const right = markIn(room, { x: 2300, y: 150 });
    const under = markIn(room, { x: 310, y: 1150 });

    expect(right).toEqual({ at: { x: 500, y: 150 }, turn: 0 });
    expect(under.at.x).toBeCloseTo(301);
    expect(under.at.y).toBeCloseTo(250);
    expect(under.turn).toBeCloseTo(Math.atan2(1000, 10));
  });

  it("never leaves the room, whichever way something lies", () => {
    for (let turn = 0; turn < Math.PI * 2; turn += 0.1) {
      const { at } = markIn(room, { x: 300 + Math.cos(turn) * 900, y: 150 + Math.sin(turn) * 900 });

      expect(at.x).toBeGreaterThanOrEqual(room.left - 1e-9);
      expect(at.x).toBeLessThanOrEqual(room.right + 1e-9);
      expect(at.y).toBeGreaterThanOrEqual(room.top - 1e-9);
      expect(at.y).toBeLessThanOrEqual(room.bottom + 1e-9);
    }
  });
});
