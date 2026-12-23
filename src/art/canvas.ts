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
  const context = created.getContext("2d", { willReadFrequently: read });

  created.width = width;
  created.height = height;

  if (context) {
    paint(context);
  }

  return created;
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
export function blob(context: CanvasRenderingContext2D, x: number, y: number, radius: number, stops: readonly string[]): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);

  stops.forEach((color, index) => gradient.addColorStop(index / Math.max(1, stops.length - 1), color));
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}
