import type { TOvergrowth } from "../core/fragment";
import type { TPainter } from "./canvas";
import type { TGritCell } from "./grit";



/**
 * The pavement's color in the street art, which grass grows over.
 */
const PAVEMENT = [203, 195, 189] as const;

/**
 * How far a pixel may be from the pavement's color, over its three channels together, and still be
 * pavement.
 */
const TOLERANCE = 60;

/**
 * The lawn's color, the lighter tufts in it, and the dark rim where turf breaks over the pavement.
 */
const TURF = { base: [90, 99, 64], tuft: [103, 113, 71], rim: [66, 74, 46] } as const;

/**
 * How wide the rim is, and how far past it moss dims the pavement, by how much overgrowth is over
 * or short of what a spot takes to grow on.
 */
const RIM = 0.035;
const MOSS = 0.05;

/**
 * The sizes of patches grass grows in, in tiles, large ones ragged by smaller, and how much each
 * counts.
 */
const PATCHES = [{ size: 2.3, weight: 0.55, layer: 0 }, { size: 0.8, weight: 0.3, layer: 1 }, { size: 0.27, weight: 0.15, layer: 2 }] as const;

/**
 * How finely the patches are worked out, in pixels, before they're smoothed over every pixel.
 */
const STEP = 4;

/**
 * Which of a street piece's pixels are pavement, one entry a pixel, by the piece.
 */
const PAVED = new Map<number, Uint8Array>();

/**
 * Rolls a number at a whole point of a plane, the same every time.
 *
 * @param x Across
 * @param y Down
 * @param layer Tells one plane apart from another
 * @returns The number, from 0 to 1
 */
function rolled(x: number, y: number, layer: number): number {
  let hash = Math.imul(x, 0x27D4EB2D) ^ Math.imul(y, 0x165667B1) ^ Math.imul(layer + 1, 0x9E3779B1);

  hash = Math.imul(hash ^ (hash >>> 15), 0x85EBCA6B);
  hash ^= hash >>> 13;

  return (hash >>> 0) / 0x100000000;
}

/**
 * Smooth noise over a plane, its rolls kept as cheap as they come: painting a town asks for tens of
 * thousands.
 *
 * @param x Across
 * @param y Down
 * @param layer Tells one plane apart from another
 * @returns The value, from 0 to 1
 */
function smooth(x: number, y: number, layer: number): number {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const across = (x - left) ** 2 * (3 - 2 * (x - left));
  const down = (y - top) ** 2 * (3 - 2 * (y - top));
  const upper = rolled(left, top, layer) * (1 - across) + rolled(left + 1, top, layer) * across;
  const lower = rolled(left, top + 1, layer) * (1 - across) + rolled(left + 1, top + 1, layer) * across;

  return upper * (1 - down) + lower * down;
}

/**
 * Finds a piece's pavement: everything of its color that runs in from its corners, so the paint on
 * the road, the same color but out on the asphalt, is left alone.
 *
 * @param pixels The piece's pixels
 * @param size Its size, in pixels
 * @returns Which pixels are pavement
 */
function pavementOf(pixels: Uint8ClampedArray, size: number): Uint8Array {
  const paved = new Uint8Array(size * size);
  const light = (index: number): boolean => PAVEMENT.reduce((off, channel, at) => off + Math.abs((pixels[index * 4 + at] ?? 0) - channel), 0) <= TOLERANCE;
  const queue = [0, size - 1, (size - 1) * size, size * size - 1].filter(light);

  queue.forEach((index) => {
    paved[index] = 1;
  });

  for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
    const column = index % size;
    const beside = [column > 0 ? index - 1 : index, column < size - 1 ? index + 1 : index, index >= size ? index - size : index, index < size * (size - 1) ? index + size : index];

    for (const next of beside) {
      if (paved[next] === 0 && light(next)) {
        paved[next] = 1;
        queue.push(next);
      }
    }
  }

  return paved;
}

/**
 * A cell to grow grass on.
 */
export interface TPlot extends TGritCell {
  /** The street piece on it */
  readonly piece: number;
  readonly grass: TOvergrowth;
}

/**
 * Grows grass over a cell's pavement, in ragged patches that spread and join the greener it gets,
 * until none of the pavement is left. The patches are laid out over the whole town rather than cell
 * by cell, and how green it is runs smoothly from corner to corner, so grass carries on from one
 * cell into the next.
 *
 * @param context The canvas context to paint the overgrown street piece on
 * @param plot The cell
 * @param pixels The street piece's pixels as they come
 * @param left Where the cell's left edge is on the canvas, in pixels
 * @param top Where its top edge is
 * @returns Whether any grows there, or nothing was painted, the piece neither
 */
export function growGrass(context: TPainter, plot: TPlot, pixels: Uint8ClampedArray, left: number, top: number): boolean {
  const { x, y, size, tile, piece, grass } = plot;

  if (Math.max(...grass) <= 0) {
    return false;
  }

  const image = new ImageData(pixels.slice(), size);
  const { data } = image;
  const paved = PAVED.get(piece) ?? pavementOf(data, size);

  PAVED.set(piece, paved);

  // How ready each spot is to be overgrown, on a coarse grid over the cell.
  const columns = size / STEP + 1;
  const field = new Float32Array(columns * columns);

  for (let row = 0; row < columns; row++) {
    for (let column = 0; column < columns; column++) {
      const across = (x * size + column * STEP) / tile;
      const down = (y * size + row * STEP) / tile;
      const u = (column * STEP) / size;
      const v = (row * STEP) / size;
      const level = (grass[0] * (1 - u) + grass[1] * u) * (1 - v) + (grass[2] * (1 - u) + grass[3] * u) * v;
      let resisting = 0;

      // All grass at 1, whatever the patches say, so they're only worked out short of it.
      for (const { size: patch, weight, layer } of level < 1 ? PATCHES : []) {
        resisting += smooth(across / patch, down / patch, layer) * weight;
      }

      // None at 0.
      field[row * columns + column] = level * 1.2 - 0.15 - resisting;
    }
  }

  // Block by block between the grid's points, passing over those nothing grows in.
  for (let row = 0; row < columns - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const at = row * columns + column;
      const corners = [field[at] ?? 0, field[at + 1] ?? 0, field[at + columns] ?? 0, field[at + columns + 1] ?? 0] as const;

      if (Math.max(...corners) > -MOSS) {
        growBlock(data, paved, plot, corners, column * STEP, row * STEP);
      }
    }
  }

  context.putImageData(image, left, top);

  return true;
}

/**
 * Grows grass over one block of a cell's pixels, by how ready each of its corners is.
 *
 * @param data The cell's pixels
 * @param paved Which of them are pavement
 * @param plot The cell
 * @param plot.x Its column
 * @param plot.y Its row
 * @param plot.size Its size, in pixels
 * @param corners How ready the block's corners are: top left, top right, bottom left, bottom right
 * @param left The block's left edge, in pixels
 * @param top Its top edge
 */
function growBlock(data: Uint8ClampedArray, paved: Uint8Array, { x, y, size }: TPlot, corners: TOvergrowth, left: number, top: number): void {
  const [topLeft, topRight, bottomLeft, bottomRight] = corners;

  for (let row = top; row < top + STEP; row++) {
    const v = (row - top) / STEP;

    for (let column = left; column < left + STEP; column++) {
      const index = row * size + column;

      if (paved[index] === 0) {
        continue;
      }

      const u = (column - left) / STEP;
      const over = (topLeft * (1 - u) + topRight * u) * (1 - v) + (bottomLeft * (1 - u) + bottomRight * u) * v;

      if (over > 0) {
        const color = over < RIM ? TURF.rim : rolled(x * size + (column >> 1), y * size + (row >> 1), 7) > 0.86 ? TURF.tuft : TURF.base;

        data[index * 4] = color[0];
        data[index * 4 + 1] = color[1];
        data[index * 4 + 2] = color[2];
      }
      else if (over > -MOSS) {
        const dim = 1 - (1 + over / MOSS) * 0.22;

        data[index * 4] = (data[index * 4] ?? 0) * dim;
        data[index * 4 + 1] = (data[index * 4 + 1] ?? 0) * (dim + 0.04);
        data[index * 4 + 2] = (data[index * 4 + 2] ?? 0) * dim;
      }
    }
  }
}
