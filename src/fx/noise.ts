import { ImageSource, ImageWrapping } from "excalibur";

import { paintCanvas } from "../art/canvas";
import { diceFor } from "../core/seed";



/**
 * The sheet's width and height, in pixels, how many soft lumps its broadest noise has across, and how much
 * fainter each finer layer over that is.
 */
const SHEET = { size: 192, lumps: 4, layers: 3, fainter: 0.42 } as const;

/**
 * Smooths how far between two points something is, so noise has no creases.
 *
 * @param share How far, from 0 to 1
 * @returns How far, eased at both ends
 */
function ease(share: number): number {
  return share * share * share * (share * (share * 6 - 15) + 10);
}

/**
 * Rolls soft, cloudy noise that joins itself at every edge.
 *
 * @param seed The roll
 * @returns How bright each pixel is, from 0 to 1, row by row
 */
function lumpy(seed: number): Float32Array {
  const { size, lumps, layers, fainter } = SHEET;
  const random = diceFor(seed, 23);
  const noise = new Float32Array(size * size);

  for (let layer = 0, across = lumps, weight = 1; layer < layers; layer++, across *= 2, weight *= fainter) {
    const slopes = Array.from({ length: across * across }, () => {
      const angle = random() * Math.PI * 2;

      return { x: Math.cos(angle), y: Math.sin(angle) };
    });
    const pull = (column: number, row: number, dx: number, dy: number): number => {
      const slope = slopes[(row % across) * across + (column % across)] ?? { x: 0, y: 0 };

      return slope.x * dx + slope.y * dy;
    };

    for (let y = 0; y < size; y++) {
      const down = (y / size) * across;
      const row = Math.floor(down);
      const dy = down - row;
      const lower = ease(dy);

      for (let x = 0; x < size; x++) {
        const over = (x / size) * across;
        const column = Math.floor(over);
        const dx = over - column;
        const right = ease(dx);
        const top = pull(column, row, dx, dy) * (1 - right) + pull(column + 1, row, dx - 1, dy) * right;
        const bottom = pull(column, row + 1, dx, dy - 1) * (1 - right) + pull(column + 1, row + 1, dx - 1, dy - 1) * right;

        noise[y * size + x] = (noise[y * size + x] ?? 0) + weight * (top * (1 - lower) + bottom * lower);
      }
    }
  }

  const least = noise.reduce((low, value) => Math.min(low, value), Infinity);
  const most = noise.reduce((high, value) => Math.max(high, value), -Infinity);

  return noise.map(value => (value - least) / (most - least));
}

let sheet: ImageSource | undefined;

/**
 * Gets the sheet of noise shaders read instead of working it out for every pixel, which phones feel: soft
 * noise in its red and, from another roll, its green. It joins itself at every edge. It's painted the first
 * time.
 *
 * @returns The sheet
 */
export function noiseSheet(): ImageSource {
  if (!sheet) {
    const { size } = SHEET;
    const [red, green] = [lumpy(1), lumpy(2)];

    sheet = ImageSource.fromHtmlCanvasElement(paintCanvas(size, size, (context) => {
      const image = context.createImageData(size, size);

      red.forEach((value, index) => {
        image.data.set([value * 255, (green[index] ?? 0) * 255, 0, 255], index * 4);
      });
      context.putImageData(image, 0, 0);
    }), { wrapping: ImageWrapping.Repeat });

    // Excalibur counts it as loaded, and sends it to the graphics card, before its picture is there.
    const { image, ready } = sheet;

    void ready.then(() => image.setAttribute("forceUpload", "true"));
  }

  return sheet;
}
