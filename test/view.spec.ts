import type { TViewSize } from "../src/core/view";

import { describe, expect, it } from "vitest";

import { isUpright, shortSide, viewScale } from "../src/core/view";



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
