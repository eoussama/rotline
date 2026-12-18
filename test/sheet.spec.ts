import { describe, expect, it } from "vitest";

import { directionAngle, directionIndex, framePosition, layoutSheet, MAX_SHEET_WIDTH, sheetFrame } from "../src/art/sheet";



describe("layoutSheet", () => {
  const sheet = layoutSheet([
    { name: "idle", frames: 4, fps: 8, loop: true },
    { name: "walk", frames: 8, fps: 12, loop: true },
    { name: "death", frames: 6, fps: 10, loop: false },
  ], 128, { x: 64, y: 110 }, { x: 64, y: 80 });

  it("stores each animation's frames direction after direction, one animation after another", () => {
    expect(sheet.animations.idle?.start).toBe(0);
    expect(sheet.animations.walk?.start).toBe(4 * 8);
    expect(sheet.animations.death?.start).toBe((4 + 8) * 8);
  });

  it("wraps frames into rows that fit the widest texture phones accept", () => {
    expect(sheet.columns * sheet.frameWidth).toBeLessThanOrEqual(MAX_SHEET_WIDTH);
    expect(sheet.columns * sheet.rows).toBeGreaterThanOrEqual((4 + 8 + 6) * 8);
  });

  it("stays narrow when there are only a few frames", () => {
    const small = layoutSheet([{ name: "idle", frames: 1, fps: 1, loop: true }], 128, { x: 0, y: 0 }, { x: 0, y: 0 });

    expect(small.columns).toBe(8);
    expect(small.rows).toBe(1);
  });

  it("turns frame rates into frame durations", () => {
    expect(sheet.animations.walk?.frameDurationMs).toBe(83);
    expect(sheet.animations.death?.loop).toBe(false);
  });

  it("finds a frame's index and position", () => {
    const walk = sheet.animations.walk!;
    const index = sheetFrame(walk, 2, 3);

    expect(index).toBe(32 + 2 * 8 + 3);
    expect(framePosition(sheet, index)).toEqual({ x: (index % sheet.columns) * 128, y: Math.floor(index / sheet.columns) * 128 });
  });
});

describe("directionIndex", () => {
  it("maps screen angles to the closest of 8 directions, clockwise from right", () => {
    expect(directionIndex(0)).toBe(0);
    expect(directionIndex(Math.PI / 2)).toBe(2);
    expect(directionIndex(Math.PI)).toBe(4);
    expect(directionIndex(-Math.PI / 2)).toBe(6);
    expect(directionIndex(-Math.PI / 4)).toBe(7);
    expect(directionIndex(0.3)).toBe(0);
    expect(directionIndex(0.5)).toBe(1);
  });

  it("round-trips with directionAngle", () => {
    for (let index = 0; index < 8; index++) {
      expect(directionIndex(directionAngle(index))).toBe(index);
    }
  });
});
