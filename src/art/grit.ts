import type { TNullable } from "@eoussama/core";
import type { TRandom } from "../core/random";
import type { TPainter } from "./canvas";

import { seededRandom } from "../core/random";
import { diceFor } from "../core/seed";
import { blob, paintSpare } from "./canvas";



/**
 * The size of the grain tile repeated over the ground, in pixels.
 */
const GRAIN_SIZE = 128;

/**
 * How much wear there is: stains and cracks per tile of ground.
 */
const STAINS_PER_TILE = 0.3;
const CRACKS_PER_TILE = 0.06;

/**
 * Picks a number in a range.
 *
 * @param random The random generator
 * @param min The lowest
 * @param max The highest
 * @returns The number
 */
function between(random: TRandom, min: number, max: number): number {
  return min + random() * (max - min);
}

/**
 * Builds a small tile of speckled grain: single pixels a little darker or lighter than what lies
 * under them.
 *
 * @param random The random generator
 * @returns The grain tile
 */
function grainTile(random: TRandom): HTMLCanvasElement | OffscreenCanvas {
  return paintSpare(GRAIN_SIZE, GRAIN_SIZE, (context) => {
    const pixels = context.createImageData(GRAIN_SIZE, GRAIN_SIZE);

    for (let index = 0; index < pixels.data.length; index += 4) {
      const light = random() < 0.5 ? 0 : 255;

      pixels.data[index] = light;
      pixels.data[index + 1] = light;
      pixels.data[index + 2] = light;
      pixels.data[index + 3] = random() * 26;
    }

    context.putImageData(pixels, 0, 0);
  });
}

/**
 * Draws one crack: a thin dark line that wanders, sometimes splitting off a short branch.
 *
 * @param context The canvas context
 * @param random The random generator
 * @param x Where it starts, across
 * @param y Where it starts, down
 * @param length How long it runs, in pixels
 * @param width How thick it is, in pixels
 */
function crack(context: TPainter, random: TRandom, x: number, y: number, length: number, width: number): void {
  const steps = 6;
  let angle = random() * Math.PI * 2;
  let [atX, atY] = [x, y];

  context.lineWidth = width;
  context.beginPath();
  context.moveTo(atX, atY);

  for (let step = 0; step < steps; step++) {
    angle += between(random, -0.7, 0.7);
    atX += Math.cos(angle) * (length / steps);
    atY += Math.sin(angle) * (length / steps);
    context.lineTo(atX, atY);

    if (width > 1 && random() < 0.25) {
      crack(context, random, atX, atY, length * 0.35, width * 0.6);
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(atX, atY);
    }
  }

  context.stroke();
}

/**
 * The seed the grain is speckled from, the same everywhere.
 */
const GRAIN_SEED = 0x6F7B;

/**
 * The grain, speckled once and repeated over the whole town.
 */
let grain: TNullable<HTMLCanvasElement | OffscreenCanvas> = null;

/**
 * Where a cell's wear is: the cell, and how big cells and tiles are.
 */
export interface TGritCell {
  /** The cell's column and row */
  readonly x: number;
  readonly y: number;
  /** A cell's size, in pixels */
  readonly size: number;
  /** A tile's size, in pixels */
  readonly tile: number;
}

/**
 * Lays one cell's stains: soft dark patches of oil and grime, and a few paler ones of dust.
 *
 * @param context The canvas context, with the cell's corner at its origin
 * @param size The cell's size, in pixels
 * @param tile A tile's size, in pixels
 * @param random The cell's dice
 */
function stains(context: TPainter, size: number, tile: number, random: TRandom): void {
  const tiles = (size * size) / (tile * tile);

  for (let count = 0; count < tiles * STAINS_PER_TILE; count++) {
    const x = random() * size;
    const y = random() * size;
    const radius = between(random, 0.4, 2.2) * tile;
    const dust = random() < 0.25;

    blob(context, x, y, radius, [dust ? "rgb(255 244 225 / 6%)" : `rgb(12 10 8 / ${between(random, 8, 20).toFixed(0)}%)`, "rgb(0 0 0 / 0%)"]);
  }
}

/**
 * Lays one cell's cracks.
 *
 * @param context The canvas context, with the cell's corner at its origin
 * @param size The cell's size, in pixels
 * @param tile A tile's size, in pixels
 * @param random The cell's dice
 */
function cracks(context: TPainter, size: number, tile: number, random: TRandom): void {
  const tiles = (size * size) / (tile * tile);

  context.strokeStyle = "rgb(18 15 12 / 42%)";
  context.lineCap = "round";
  context.lineJoin = "round";

  for (let count = 0; count < tiles * CRACKS_PER_TILE; count++) {
    crack(context, random, random() * size, random() * size, between(random, 0.6, 1.8) * tile, between(random, 1.2, 2.2));
  }
}

/**
 * Wears a cell's ground: darker stains, faint dust and thin cracks, then fine grain over
 * everything. The wear is laid out over the whole town rather than cell by cell: a cell also
 * paints the wear of its neighbors that spills over its edges, and the grain repeats from the
 * town's corner, so cells meet without a seam. The same seed always wears the same way.
 *
 * @param context The canvas context, with the cell's corner at its origin
 * @param cell The cell
 * @param seed The seed the wear is rolled from
 * @param cracked Whether the ground cracks, unlike a lawn
 */
export function paintGrit(context: TPainter, cell: TGritCell, seed: number, cracked = true): void {
  const { x, y, size, tile } = cell;
  const layers = cracked ? [[0, stains], [1, cracks]] as const : [[0, stains]] as const;

  context.save();

  // Neighbors in the same order from every cell, so where two cells paint the same patch they
  // layer it the same way.
  for (const [layer, paint] of layers) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        context.save();
        context.translate(dx * size, dy * size);
        paint(context, size, tile, diceFor(seed, x + dx, y + dy, layer));
        context.restore();
      }
    }
  }

  grain ??= grainTile(seededRandom(GRAIN_SEED));

  const pattern = context.createPattern(grain, "repeat");

  if (pattern) {
    const repeat = (value: number): number => ((value % GRAIN_SIZE) + GRAIN_SIZE) % GRAIN_SIZE;

    pattern.setTransform(new DOMMatrix().translate(-repeat(x * size), -repeat(y * size)));
    context.fillStyle = pattern;
    context.fillRect(0, 0, size, size);
  }

  context.restore();
}
