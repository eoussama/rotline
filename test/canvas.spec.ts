import { describe, expect, it, vi } from "vitest";

import { paintPixels } from "../src/art/canvas";



/**
 * Stands in for a canvas that hands out the same pixels whatever's painted on it.
 *
 * @param pixels The pixels
 */
function handOut(pixels: Uint8ClampedArray): void {
  vi.stubGlobal("OffscreenCanvas", class {
    getContext() {
      return { getImageData: () => ({ data: pixels }) };
    }
  });
}

describe("painting for the pixels alone", () => {
  it("hands over what was painted", () => {
    const pixels = new Uint8ClampedArray(400).fill(255);

    handOut(pixels);
    expect(paintPixels(10, () => {})).toBe(pixels);
  });

  it("hands over nothing where the browser makes up noise or blanks in its place", () => {
    handOut(Uint8ClampedArray.from({ length: 400 }, (_, index) => (index * 37) % 256));
    expect(paintPixels(10, () => {})).toBeNull();
    handOut(new Uint8ClampedArray(400));
    expect(paintPixels(10, () => {})).toBeNull();
  });
});
