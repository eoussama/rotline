import type { TNullable } from "@eoussama/core";
import type { TGround } from "../core/fragment";
import type { TPainter, TPixels } from "./canvas";

import { CELL_TILES } from "../core/grid";
import { PIECES, SOFT_PIECES } from "../world/pieces";
import { paintPixels } from "./canvas";
import { paintGrit } from "./grit";
import { growGrass } from "./overgrowth";
import { paintSea } from "./sea";



/**
 * The seed each cell's ground wear is painted from, mixed with the cell, so the same cell always
 * wears the same way.
 */
const GRIT_SEED = 0x6F7A;

/**
 * How many pixels of its own edge each cell's ground repeats past its sides, under its neighbors',
 * so the camera's fractional zoom never opens a hairline seam between cells.
 */
export const SKIRT = 1;

/**
 * Each street piece's pixels, by its index in the streets tileset, for those grass has grown on, or `null` where they
 * can't be read.
 */
const PIECE_PIXELS = new Map<number, TNullable<TPixels>>();

/**
 * The street pieces: the image they're all on, how large a tile is on it, in pixels, and how many make a row.
 */
export interface TPieces {
  readonly image: CanvasImageSource;
  readonly tile: number;
  readonly columns: number;
}

/**
 * Works out how large a cell's painted ground is, its skirt and all.
 *
 * @param tile A tile's size, in pixels
 * @returns How wide and how tall it is, in pixels
 */
export function groundSize(tile: number): number {
  return CELL_TILES * tile + SKIRT * 2;
}

/**
 * Finds where a street piece lies in the streets tileset.
 *
 * @param piece The street piece, by its index
 * @param streets The tileset
 * @returns Its corner and how large it is, in pixels
 */
function pieceBox(piece: number, streets: TPieces): { readonly x: number; readonly y: number; readonly size: number } {
  const { tile, columns } = streets;
  const size = CELL_TILES * tile;
  const perRow = columns / CELL_TILES;

  return { x: (piece % perRow) * size, y: Math.floor(piece / perRow) * size, size };
}

/**
 * Gets a street piece's pixels, read once and kept: reading them back off each cell's canvas would make
 * the game wait for the graphics card.
 *
 * @param piece The street piece, by its index in the streets tileset
 * @param streets The tileset
 * @returns Its pixels, or `null` where they can't be read
 */
function piecePixels(piece: number, streets: TPieces): TNullable<TPixels> {
  let pixels = PIECE_PIXELS.get(piece);

  if (pixels === undefined) {
    const { x, y, size } = pieceBox(piece, streets);

    pixels = paintPixels(size, context => context.drawImage(streets.image, x, y, size, size, 0, 0, size, size));
    PIECE_PIXELS.set(piece, pixels);
  }

  return pixels;
}

/**
 * Finds what of a street piece shows when it's laid shifted by its skirt one way, with another laid over it in place.
 *
 * @param way Which way it's shifted: -1, 1, or 0 for not at all
 * @param size How large the piece is that way, in pixels
 * @returns Where that starts on it, and how much of it there is, in pixels
 */
function showing(way: number, size: number): readonly [number, number] {
  return way === 0 ? [0, size] : [way < 0 ? 0 : size - SKIRT, SKIRT];
}

/**
 * Lays a street piece, its edge pixels repeated out into the skirt.
 *
 * @param context The canvas
 * @param piece The street piece, by its index
 * @param streets The tileset
 */
function layPiece(context: TPainter, piece: number, streets: TPieces): void {
  const { x, y, size } = pieceBox(piece, streets);

  for (const down of [-1, 0, 1]) {
    for (const across of [-1, 0, 1]) {
      const [left, width] = showing(across, size);
      const [top, height] = showing(down, size);

      context.drawImage(streets.image, x + left, y + top, width, height, SKIRT + across * SKIRT + left, SKIRT + down * SKIRT + top, width, height);
    }
  }
}

/**
 * Paints a cell's ground: its street piece, worn with grit seeded by the cell and overgrown as far as the town has it,
 * or the sea.
 *
 * @param context The canvas to paint it on, as large as `groundSize` has it
 * @param ground The cell's ground
 * @param streets The streets tileset
 */
export function paintGround(context: TPainter, ground: TGround, streets: TPieces): void {
  const { cell: { x, y }, piece, grass, shores } = ground;
  const { tile } = streets;
  const size = CELL_TILES * tile;
  const plot = { x, y, size, tile };
  const pixels = grass ? piecePixels(piece, streets) : null;

  // Grass is painted along with the piece it grows on, and left out where that can't be read.
  if (grass && pixels) {
    growGrass(context, { ...plot, piece, grass }, pixels, SKIRT, SKIRT);
  }
  else {
    layPiece(context, piece, streets);
  }

  context.save();
  context.translate(SKIRT, SKIRT);

  if (piece === PIECES.sea) {
    paintSea(context, plot, GRIT_SEED, shores ?? []);
  }
  else {
    paintGrit(context, plot, GRIT_SEED, !SOFT_PIECES.has(piece));
  }

  context.restore();

  // What was painted over the piece repeats out into the skirt too.
  if (grass || piece === PIECES.sea) {
    const { canvas } = context;
    const far = SKIRT + size;

    context.drawImage(canvas, SKIRT, SKIRT, size, 1, SKIRT, 0, size, SKIRT);
    context.drawImage(canvas, SKIRT, far - 1, size, 1, SKIRT, far, size, SKIRT);
    context.drawImage(canvas, SKIRT, 0, 1, far + SKIRT, 0, 0, SKIRT, far + SKIRT);
    context.drawImage(canvas, far - 1, 0, 1, far + SKIRT, far, 0, SKIRT, far + SKIRT);
  }
}
