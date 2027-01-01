import type { TNullable } from "@eoussama/core";
import type { TVec } from "../core/vec";

import { ZERO } from "../core/vec";



/**
 * What a canvas is painted with, on the page or in a worker.
 */
export type TPainter = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * A picture's pixels: four numbers each, from the top left corner, row by row.
 */
export type TPixels = Uint8ClampedArray<ArrayBuffer>;

/**
 * The most pixels a canvas can have to be painted without the graphics card, which is a little slower but never holds
 * the game up: a card does the first time it's given something new to paint, such as the first dent in a car.
 */
const SMALL = 512 ** 2;

/**
 * Paints a canvas.
 *
 * @param width Its width, in pixels
 * @param height Its height, in pixels
 * @param paint Draws on it
 * @param read Whether its pixels are read back, which is far faster on a canvas made for it
 * @returns The canvas
 */
export function paintCanvas(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void, read = false): HTMLCanvasElement {
  const created = document.createElement("canvas");
  const context = created.getContext("2d", { willReadFrequently: read || width * height <= SMALL });

  created.width = width;
  created.height = height;

  if (context) {
    paint(context);
  }

  return created;
}

/**
 * Paints a canvas to paint others with or to read back, as `paintCanvas` does, in a worker too.
 *
 * @param width Its width, in pixels
 * @param height Its height, in pixels
 * @param paint Draws on it
 * @returns The canvas
 */
export function paintSpare(width: number, height: number, paint: (context: TPainter) => void): HTMLCanvasElement | OffscreenCanvas {
  if ("document" in globalThis) {
    return paintCanvas(width, height, paint, true);
  }

  const created = new OffscreenCanvas(width, height);
  const context = created.getContext("2d", { willReadFrequently: true });

  if (context) {
    paint(context);
  }

  return created;
}

/**
 * Paints a square picture for its pixels alone, on the page or in a worker.
 *
 * @param size How wide and tall it is, in pixels
 * @param paint Draws on it, leaving none of it see-through
 * @returns Its pixels, or `null` where there's nothing to paint with, or to read them back: a browser set to keep
 * pages from telling people apart by their canvas hands out noise or blanks instead
 */
export function paintPixels(size: number, paint: (context: TPainter) => void): TNullable<TPixels> {
  let pixels: TNullable<TPixels> = null;

  paintSpare(size, size, (context) => {
    paint(context);

    const { data } = context.getImageData(0, 0, size, size);

    // The first few tell: noise is see-through here and there.
    if (data.subarray(0, 32).every((value, index) => index % 4 !== 3 || value === 255)) {
      pixels = data;
    }
  });

  return pixels;
}

/**
 * Lays out a path from point to point, for what comes next to close, fill or stroke.
 *
 * @param context The canvas
 * @param points The points
 * @param by How far all of it is shifted
 */
export function trace(context: CanvasRenderingContext2D, points: readonly TVec[], by: TVec = ZERO): void {
  context.beginPath();
  points.forEach(({ x, y }) => context.lineTo(x + by.x, y + by.y));
}

/**
 * Fills a radial gradient circle.
 *
 * @param context The canvas
 * @param x Its center, across
 * @param y Its center, down
 * @param radius Its radius
 * @param stops The gradient's colors from the center out
 */
export function blob(context: TPainter, x: number, y: number, radius: number, stops: readonly string[]): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);

  stops.forEach((color, index) => gradient.addColorStop(index / Math.max(1, stops.length - 1), color));
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}
