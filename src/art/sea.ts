import type { TRandom } from "../core/random";
import type { TPainter } from "./canvas";
import type { TGritCell } from "./grit";

import { diceFor } from "../core/seed";
import { blob } from "./canvas";



/**
 * The sea's colors: deeper patches in its own, the foam where it laps the quay, and the quay's
 * wall, its lip, its seams and the weed at its foot.
 */
const COLORS = {
  deep: "rgb(20 40 50 / 22%)",
  clear: "rgb(20 40 50 / 0%)",
  foam: "rgb(206 220 218 / 46%)",
  wall: "#6d6862",
  lip: "#a39c95",
  seam: "#514d48",
  weed: "#3f4a35",
  shade: "rgb(8 14 18 / 38%)",
} as const;

/**
 * How tall the quay's wall shows, facing the camera, and how thick its lip is elsewhere, in tiles.
 */
export const QUAY = { wall: 0.62, lip: 0.09 } as const;

/**
 * How far the land shades the sea to its right, in tiles.
 */
const SHADE = 0.45;

/**
 * How many darker patches each cell's water has.
 */
const PATCHES = 5;

/**
 * How far apart the wall's seams are, in tiles.
 */
const SEAM = 1.5;

/**
 * Mottles one cell's water with soft patches a shade darker, so it isn't one flat color under the
 * ripples.
 *
 * @param context The canvas context, with the cell's corner at its origin
 * @param size The cell's size, in pixels
 * @param tile A tile's size, in pixels
 * @param random The cell's dice
 */
function mottle(context: TPainter, size: number, tile: number, random: TRandom): void {
  for (let patch = 0; patch < PATCHES; patch++) {
    const [x, y] = [random() * size, random() * size];

    context.save();
    context.translate(x, y);
    context.scale(2.2, 1);
    blob(context, 0, 0, (0.7 + random() * 0.9) * tile, [COLORS.deep, COLORS.clear]);
    context.restore();
  }
}

/**
 * Paints a cell of still sea over its plain color: deeper patches, laid out over the whole town so
 * cells meet without a seam, and along the sides where it laps against land, the quay's wall where it
 * faces the camera, its lip elsewhere, foam along both and the land's shade.
 *
 * @param context The canvas context, with the cell's corner at its origin
 * @param cell The cell
 * @param seed The seed the patches are rolled from
 * @param shores The sides land is on
 */
export function paintSea(context: TPainter, cell: TGritCell, seed: number, shores: readonly string[]): void {
  const { x, y, size, tile } = cell;

  context.save();
  context.beginPath();
  context.rect(0, 0, size, size);
  context.clip();

  // Neighbors in the same order from every cell, so patches crossing an edge match on both sides.
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      context.save();
      context.translate(dx * size, dy * size);
      mottle(context, size, tile, diceFor(seed, x + dx, y + dy, 3));
      context.restore();
    }
  }

  const on = new Set(shores);
  const lip = tile * QUAY.lip;
  const foam = (left: number, top: number, width: number, height: number): void => {
    context.fillStyle = COLORS.foam;
    context.fillRect(left, top, width, height);
  };

  if (on.has("west")) {
    context.fillStyle = COLORS.shade;
    context.fillRect(0, 0, tile * SHADE, size);
    context.fillStyle = COLORS.lip;
    context.fillRect(0, 0, lip, size);
    foam(lip, 0, lip * 0.6, size);
  }

  if (on.has("east")) {
    context.fillStyle = COLORS.lip;
    context.fillRect(size - lip, 0, lip, size);
    foam(size - lip * 1.6, 0, lip * 0.6, size);
  }

  if (on.has("south")) {
    context.fillStyle = COLORS.lip;
    context.fillRect(0, size - lip, size, lip);
    foam(0, size - lip * 1.6, size, lip * 0.6);
  }

  // The quay's wall faces the camera below the land above it.
  if (on.has("north")) {
    const wall = tile * QUAY.wall;

    context.fillStyle = COLORS.wall;
    context.fillRect(0, 0, size, wall);
    context.fillStyle = COLORS.seam;

    for (let seam = 0; seam < size; seam += tile * SEAM) {
      context.fillRect(seam, 0, tile * 0.04, wall);
    }

    context.fillStyle = COLORS.weed;
    context.fillRect(0, wall - tile * 0.14, size, tile * 0.14);
    context.fillStyle = COLORS.lip;
    context.fillRect(0, 0, size, lip);
    context.fillStyle = COLORS.shade;
    context.fillRect(0, wall, size, tile * 0.22);
    foam(0, wall, size, lip * 0.7);
  }

  context.restore();
}
