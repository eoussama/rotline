import type { TNullable } from "@eoussama/core";
import type { TPixels } from "./canvas";
import type { TPieces } from "./ground-paint";
import type { TGroundAsked, TGroundPainted, TPiecesAt } from "./side-painter";

import { tryCatch } from "@eoussama/core";

import { paintPixels } from "./canvas";
import { groundSize, paintGround } from "./ground-paint";



/**
 * The street pieces, on their way or there, or `null` until the first cell it's asked for.
 */
let pieces: TNullable<Promise<TPieces>> = null;

/**
 * Downloads the street pieces, which the browser still has from the page.
 *
 * @param at Where they are
 * @returns The pieces
 */
async function fetchPieces(at: TPiecesAt): Promise<TPieces> {
  const { url, tile, columns } = at;
  const file = await fetch(url);

  return { image: await createImageBitmap(await file.blob()), tile, columns };
}

/**
 * Checks whether pixels are what was painted. A browser set to keep pages from telling people apart by their canvas
 * hands out noise instead, and ground is never see-through.
 *
 * @param pixels The pixels
 * @returns Whether the first few are solid
 */
function solid(pixels: TPixels): boolean {
  return pixels.subarray(0, 32).every((value, index) => index % 4 !== 3 || value === 255);
}

/**
 * Paints a cell's ground.
 *
 * @param asked The cell
 * @returns Its pixels, or `null` where there's nothing to paint with, or to read them back
 */
async function paint(asked: TGroundAsked): Promise<TNullable<TPixels>> {
  const laid = await (pieces ??= fetchPieces(asked.pieces));
  const pixels = paintPixels(groundSize(laid.tile), context => paintGround(context, asked.ground, laid));

  return pixels && solid(pixels) ? pixels : null;
}

addEventListener("message", async ({ data }: MessageEvent<TGroundAsked>) => {
  const [, pixels] = await tryCatch(paint(data));
  const painted: TGroundPainted = { id: data.id, pixels: pixels ?? null };

  postMessage(painted, { transfer: pixels ? [pixels.buffer] : [] });
});
