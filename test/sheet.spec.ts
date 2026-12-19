import { describe, expect, it } from "vitest";

import { directionAngle, directionIndex, layoutAnimations, packFrames, sheetFrame } from "../src/art/sheet";
import { touchesEdge, visibleBox } from "../tools/sprite-baker/trim";



describe("layoutAnimations", () => {
  const { animations, frameCount } = layoutAnimations([
    { name: "idle", frames: 4, fps: 8, loop: true },
    { name: "walk", frames: 8, fps: 12, loop: true },
    { name: "death", frames: 6, fps: 10, loop: false },
  ], 8);

  it("lists each animation's frames direction after direction, one animation after another", () => {
    expect(animations.idle?.start).toBe(0);
    expect(animations.walk?.start).toBe(4 * 8);
    expect(animations.death?.start).toBe((4 + 8) * 8);
    expect(frameCount).toBe((4 + 8 + 6) * 8);
  });

  it("lays out as many directions as a sheet faces", () => {
    const sixteen = layoutAnimations([{ name: "idle", frames: 4, fps: 8, loop: true }, { name: "walk", frames: 8, fps: 12, loop: true }], 16);

    expect(sixteen.animations.walk?.start).toBe(4 * 16);
    expect(sixteen.frameCount).toBe((4 + 8) * 16);
  });

  it("turns frame rates into frame durations", () => {
    expect(animations.walk?.frameDurationMs).toBe(83);
    expect(animations.death?.loop).toBe(false);
  });

  it("finds a frame's index", () => {
    expect(sheetFrame(animations.walk!, 2, 3)).toBe(32 + 2 * 8 + 3);
  });
});

describe("packFrames", () => {
  const sizes = [{ width: 30, height: 10 }, { width: 30, height: 40 }, { width: 30, height: 20 }, { width: 30, height: 5 }];
  const packed = packFrames(sizes, 70, 2);

  it("keeps frames within the width and apart from each other", () => {
    const boxes = packed.positions.map((position, index) => ({ ...position, ...sizes[index]! }));

    for (const box of boxes) {
      expect(box.x + box.width).toBeLessThanOrEqual(packed.width);
      expect(box.y + box.height).toBeLessThanOrEqual(packed.height);
    }

    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      const apart = a.x + a.width + 2 <= b.x || b.x + b.width + 2 <= a.x || a.y + a.height + 2 <= b.y || b.y + b.height + 2 <= a.y;

      expect(apart).toBe(true);
    }));
    expect(packed.width).toBeLessThanOrEqual(70);
  });

  it("puts the tallest frames on the first shelf", () => {
    expect(packed.positions[1]).toEqual({ x: 2, y: 2 });
    expect(packed.positions[2]).toEqual({ x: 34, y: 2 });
    expect(packed.positions[0]?.y).toBe(44);
  });
});

describe("visibleBox", () => {
  /**
   * Builds a transparent RGBA image with some opaque pixels.
   *
   * @param width The image width
   * @param height The image height
   * @param solid The opaque pixels, as [x, y]
   * @returns The pixels
   */
  function image(width: number, height: number, solid: [number, number][]): Uint8ClampedArray {
    const pixels = new Uint8ClampedArray(width * height * 4);

    for (const [x, y] of solid) {
      pixels[(y * width + x) * 4 + 3] = 255;
    }

    return pixels;
  }

  it("finds the box around the visible pixels", () => {
    expect(visibleBox(image(6, 6, [[1, 2], [4, 3]]), 6, 6)).toEqual({ x: 1, y: 2, width: 4, height: 2 });
  });

  it("finds nothing in an empty image", () => {
    expect(visibleBox(image(4, 4, []), 4, 4)).toBeNull();
  });

  it("tells when a drawing reaches the edge", () => {
    expect(touchesEdge({ x: 1, y: 1, width: 3, height: 3 }, 6, 6)).toBe(false);
    expect(touchesEdge({ x: 1, y: 1, width: 5, height: 3 }, 6, 6)).toBe(true);
  });
});

describe("directionIndex", () => {
  it("maps screen angles to the closest of 8 directions, clockwise from right", () => {
    expect(directionIndex(0, 8)).toBe(0);
    expect(directionIndex(Math.PI / 2, 8)).toBe(2);
    expect(directionIndex(Math.PI, 8)).toBe(4);
    expect(directionIndex(-Math.PI / 2, 8)).toBe(6);
    expect(directionIndex(-Math.PI / 4, 8)).toBe(7);
    expect(directionIndex(0.3, 8)).toBe(0);
    expect(directionIndex(0.5, 8)).toBe(1);
  });

  it("splits the circle finer with 16 directions", () => {
    expect(directionIndex(Math.PI / 8, 16)).toBe(1);
    expect(directionIndex(Math.PI / 2, 16)).toBe(4);
    expect(directionIndex(-Math.PI / 8, 16)).toBe(15);
    expect(directionIndex(0.3, 16)).toBe(1);
  });

  it("round-trips with directionAngle", () => {
    for (const count of [8, 16]) {
      for (let index = 0; index < count; index++) {
        expect(directionIndex(directionAngle(index, count), count)).toBe(index);
      }
    }
  });
});
