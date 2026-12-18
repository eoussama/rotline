import { describe, expect, it } from "vitest";

import { DIRECTIONS } from "../src/actors/characters/direction";
import { idleFrame, SPRITE_LAYOUT, walkFrames } from "../src/actors/characters/sprite-layout";



describe("sprite layout", () => {
  it("walks along one row per direction: down, up, left, right", () => {
    expect(walkFrames("down")).toEqual([0, 1, 2]);
    expect(walkFrames("up")).toEqual([3, 4, 5]);
    expect(walkFrames("left")).toEqual([6, 7, 8]);
    expect(walkFrames("right")).toEqual([9, 10, 11]);
  });

  it("stands on the middle frame of each row", () => {
    expect(idleFrame("down")).toBe(1);
    expect(idleFrame("up")).toBe(4);
    expect(idleFrame("left")).toBe(7);
    expect(idleFrame("right")).toBe(10);
  });

  it("stays inside the sheet", () => {
    const frameCount = SPRITE_LAYOUT.columns * SPRITE_LAYOUT.rows;

    for (const direction of DIRECTIONS) {
      for (const frame of [...walkFrames(direction), idleFrame(direction)]) {
        expect(frame).toBeGreaterThanOrEqual(0);
        expect(frame).toBeLessThan(frameCount);
      }
    }
  });
});
