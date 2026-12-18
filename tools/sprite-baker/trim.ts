import type { TNullable } from "@eoussama/core";



/**
 * A rectangle of pixels.
 */
export interface TPixelBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Finds the smallest box holding every visible pixel of an RGBA image.
 *
 * @param pixels The image's pixels, 4 bytes each, row by row (as from `getImageData`)
 * @param width The image width
 * @param height The image height
 * @returns The box, or `null` when the image is fully transparent
 */
export function visibleBox(pixels: Uint8ClampedArray, width: number, height: number): TNullable<TPixelBox> {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((pixels[(y * width + x) * 4 + 3] ?? 0) > 0) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }

  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/**
 * Checks whether a box touches the edge of its image, meaning the drawing was likely cut off.
 *
 * @param box The box
 * @param width The image width
 * @param height The image height
 * @returns Whether it touches any edge
 */
export function touchesEdge(box: TPixelBox, width: number, height: number): boolean {
  return box.x === 0 || box.y === 0 || box.x + box.width === width || box.y + box.height === height;
}
