import { describe, expect, it } from "vitest";

import { outline } from "../tools/sprite-baker/outline";



/**
 * Builds a transparent RGBA image with some opaque white pixels.
 *
 * @param width The image width
 * @param height The image height
 * @param opaque The opaque pixels, as `[x, y]`
 * @returns The pixels
 */
function image(width: number, height: number, opaque: readonly (readonly [number, number])[]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);

  for (const [x, y] of opaque) {
    pixels.set([255, 255, 255, 255], (y * width + x) * 4);
  }

  return pixels;
}

/**
 * Reads one pixel.
 *
 * @param pixels The pixels
 * @param width The image width
 * @param x The column
 * @param y The row
 * @returns The pixel's RGBA values
 */
function at(pixels: Uint8ClampedArray, width: number, x: number, y: number): number[] {
  return [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
}

const BLACK = { r: 0, g: 0, b: 0, a: 230 };

describe("outline", () => {
  it("rings a solid pixel and leaves it untouched", () => {
    const pixels = image(5, 5, [[2, 2]]);

    outline(pixels, 5, 5, 1, BLACK);

    expect(at(pixels, 5, 2, 2)).toEqual([255, 255, 255, 255]);
    expect(at(pixels, 5, 1, 2)).toEqual([0, 0, 0, 230]);
    expect(at(pixels, 5, 2, 3)).toEqual([0, 0, 0, 230]);
  });

  it("stays within the thickness", () => {
    const pixels = image(7, 7, [[3, 3]]);

    outline(pixels, 7, 7, 1, BLACK);

    expect(at(pixels, 7, 1, 3)).toEqual([0, 0, 0, 0]);
    expect(at(pixels, 7, 2, 2)).toEqual([0, 0, 0, 0]);
  });

  it("ignores faint pixels such as shadows", () => {
    const pixels = new Uint8ClampedArray(5 * 5 * 4);

    pixels.set([0, 0, 0, 80], (2 * 5 + 2) * 4);
    outline(pixels, 5, 5, 1, BLACK);

    expect(at(pixels, 5, 1, 2)).toEqual([0, 0, 0, 0]);
  });
});
