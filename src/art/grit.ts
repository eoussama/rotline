import type { TRandom } from "../core/random";

import { blob, paintCanvas } from "./canvas";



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
function grainTile(random: TRandom): HTMLCanvasElement {
  return paintCanvas(GRAIN_SIZE, GRAIN_SIZE, (context) => {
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
function crack(context: CanvasRenderingContext2D, random: TRandom, x: number, y: number, length: number, width: number): void {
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
 * Wears the ground: fine grain all over, darker stains, faint dust and thin cracks, painted once
 * over the composed ground from a fixed seed, so every run looks the same.
 *
 * @param context The canvas context the ground is drawn in
 * @param width The ground's width, in pixels
 * @param height The ground's height, in pixels
 * @param tile A tile's size, in pixels
 * @param random The random generator, seeded
 */
export function paintGrit(context: CanvasRenderingContext2D, width: number, height: number, tile: number, random: TRandom): void {
  const tiles = (width * height) / (tile * tile);
  const grain = context.createPattern(grainTile(random), "repeat");

  context.save();

  // Stains: soft dark patches of oil and grime, and a few paler ones of dust.
  for (let count = 0; count < tiles * STAINS_PER_TILE; count++) {
    const x = random() * width;
    const y = random() * height;
    const radius = between(random, 0.4, 2.2) * tile;
    const dust = random() < 0.25;

    blob(context, x, y, radius, [dust ? "rgb(255 244 225 / 6%)" : `rgb(12 10 8 / ${between(random, 8, 20).toFixed(0)}%)`, "rgb(0 0 0 / 0%)"]);
  }

  // Cracks.
  context.strokeStyle = "rgb(18 15 12 / 42%)";
  context.lineCap = "round";
  context.lineJoin = "round";

  for (let count = 0; count < tiles * CRACKS_PER_TILE; count++) {
    crack(context, random, random() * width, random() * height, between(random, 0.6, 1.8) * tile, between(random, 1.2, 2.2));
  }

  // Grain over everything.
  if (grain) {
    context.fillStyle = grain;
    context.fillRect(0, 0, width, height);
  }

  context.restore();
}
