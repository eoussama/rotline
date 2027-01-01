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
 * Paints a cell's ground.
 *
 * @param asked The cell
 * @returns Its pixels, or `null` where there's nothing to paint with, or to read them back
 */
async function paint(asked: TGroundAsked): Promise<TNullable<TPixels>> {
  const laid = await (pieces ??= fetchPieces(asked.pieces));

  return paintPixels(groundSize(laid.tile), context => paintGround(context, asked.ground, laid));
}

addEventListener("message", async ({ data }: MessageEvent<TGroundAsked>) => {
  const [, pixels] = await tryCatch(paint(data));
  const painted: TGroundPainted = { id: data.id, pixels: pixels ?? null };

  postMessage(painted, { transfer: pixels ? [pixels.buffer] : [] });
});
